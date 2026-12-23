import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { knowledgeChunks, knowledgeSources, type AppDatabase } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { manualKnowledgeSourceSchema } from "@/lib/validation/schemas";
import { extractDocumentText } from "@/lib/security/file-upload";
import { sanitizeUntrustedText } from "@/lib/security/prompt-guard";
import { chunkText } from "@/lib/scanner/chunker";
import { generateEmbeddings } from "@/lib/ai/gemini";
import { buildUserStorageKey, uploadObject } from "@/lib/storage/neon-storage";
import { isGeminiConfigured, isNeonStorageConfigured } from "@/lib/env";
import { mapKnowledgeSource } from "@/lib/db/mappers";

async function indexSourceContent(params: {
  db: AppDatabase;
  ownerId: string;
  sourceId: string;
  twinId: string | null;
  title: string;
  sourceUri: string;
  rawContent: string;
}): Promise<{ status: "indexed" | "failed"; chunkCount: number; errorMessage: string | null }> {
  const sanitized = sanitizeUntrustedText(params.rawContent, 80000).sanitized;
  const chunks = chunkText(sanitized, { maxChars: 900, overlapChars: 150 }).slice(0, 60);

  if (chunks.length === 0) {
    await params.db
      .update(knowledgeSources)
      .set({
        status: "failed",
        errorMessage: "No indexable text chunks could be produced from this content.",
        chunkCount: 0,
        updatedAt: new Date(),
      })
      .where(and(eq(knowledgeSources.id, params.sourceId), eq(knowledgeSources.ownerId, params.ownerId)));
    return { status: "failed", chunkCount: 0, errorMessage: "No indexable text found." };
  }

  await params.db
    .delete(knowledgeChunks)
    .where(and(eq(knowledgeChunks.sourceId, params.sourceId), eq(knowledgeChunks.ownerId, params.ownerId)));

  if (!isGeminiConfigured()) {
    await params.db.insert(knowledgeChunks).values(
      chunks.map((chunk, idx) => ({
        ownerId: params.ownerId,
        sourceId: params.sourceId,
        twinId: params.twinId,
        websiteId: null,
        pageId: null,
        chunkIndex: idx,
        content: chunk.content,
        tokenCount: chunk.tokenCount,
        sourceUrl: params.sourceUri,
        sourceTitle: params.title,
        metadata: { embedded: false, reason: "GEMINI_API_KEY missing" },
        embedding: null,
      }))
    );

    const msg =
      "Content extracted and saved, but GEMINI_API_KEY is not configured so pgvector embeddings could not be generated. Configure the key and click Reprocess.";
    await params.db
      .update(knowledgeSources)
      .set({
        status: "failed",
        errorMessage: msg,
        chunkCount: chunks.length,
        lastSyncedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(knowledgeSources.id, params.sourceId), eq(knowledgeSources.ownerId, params.ownerId)));

    return { status: "failed", chunkCount: chunks.length, errorMessage: msg };
  }

  try {
    const vectors = await generateEmbeddings(chunks.map((c) => c.content));
    await params.db.insert(knowledgeChunks).values(
      chunks.map((chunk, idx) => ({
        ownerId: params.ownerId,
        sourceId: params.sourceId,
        twinId: params.twinId,
        websiteId: null,
        pageId: null,
        chunkIndex: idx,
        content: chunk.content,
        tokenCount: chunk.tokenCount,
        sourceUrl: params.sourceUri,
        sourceTitle: params.title,
        metadata: { embedded: true },
        embedding: vectors[idx],
      }))
    );

    await params.db
      .update(knowledgeSources)
      .set({
        status: "indexed",
        errorMessage: null,
        chunkCount: chunks.length,
        lastSyncedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(knowledgeSources.id, params.sourceId), eq(knowledgeSources.ownerId, params.ownerId)));

    return { status: "indexed", chunkCount: chunks.length, errorMessage: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to generate embeddings.";
    await params.db
      .update(knowledgeSources)
      .set({
        status: "failed",
        errorMessage: msg,
        lastSyncedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(knowledgeSources.id, params.sourceId), eq(knowledgeSources.ownerId, params.ownerId)));
    return { status: "failed", chunkCount: 0, errorMessage: msg };
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const folder = searchParams.get("folder")?.trim();
  const twinId = searchParams.get("twinId")?.trim();

  const filters = [eq(knowledgeSources.ownerId, auth.ctx.userId)];
  if (folder) filters.push(eq(knowledgeSources.folder, folder));
  if (twinId) filters.push(eq(knowledgeSources.twinId, twinId));

  const rows = await auth.ctx.db
    .select()
    .from(knowledgeSources)
    .where(and(...filters))
    .orderBy(desc(knowledgeSources.createdAt))
    .limit(200);

  return NextResponse.json({
    sources: rows.map((r) => ({ ...mapKnowledgeSource(r), raw_content: null })),
  });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const contentType = request.headers.get("content-type") || "";
  const { db, userId } = auth.ctx;

  let title = "";
  let folder = "General";
  let sourceType: "pdf" | "docx" | "txt" | "faq" | "catalogue" | "business_info" | "manual" = "manual";
  let twinId: string | null = null;
  let rawContent = "";
  let fileSizeBytes: number | null = null;
  let mimeType: string | null = null;
  let sourceUri = "";
  let storageKey: string | null = null;
  let storedInObjectStorage = false;

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please attach a file to upload." }, { status: 400 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const extracted = extractDocumentText(buf, file.name);
    if (!extracted.ok) {
      return NextResponse.json({ error: extracted.error }, { status: 400 });
    }

    title = String(formData.get("title") || file.name).trim().slice(0, 180);
    folder = String(formData.get("folder") || "Uploads").trim().slice(0, 80) || "Uploads";
    twinId = String(formData.get("twin_id") || "").trim() || null;
    sourceType = extracted.sourceType;
    rawContent = extracted.text;
    fileSizeBytes = buf.byteLength;
    mimeType = file.type || "application/octet-stream";

    // Upload raw document binary to Neon Object Storage when configured
    if (isNeonStorageConfigured()) {
      const key = buildUserStorageKey(userId, file.name);
      await uploadObject({ key, body: buf, contentType: mimeType });
      storageKey = key;
      storedInObjectStorage = true;
      sourceUri = `neon-storage://${key}`;
    } else {
      sourceUri = `inline-extract://${file.name}`;
    }
  } else {
    const body = await request.json().catch(() => null);
    const parsed = manualKnowledgeSourceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid knowledge source payload." },
        { status: 400 }
      );
    }
    title = parsed.data.title;
    folder = parsed.data.folder;
    sourceType = parsed.data.source_type;
    twinId = parsed.data.twin_id || null;
    rawContent = parsed.data.content;
    sourceUri = `${sourceType}://${encodeURIComponent(title.toLowerCase().replace(/\s+/g, "-"))}`;
  }

  const contentHash = crypto.createHash("sha256").update(rawContent).digest("hex");

  const [created] = await db
    .insert(knowledgeSources)
    .values({
      ownerId: userId,
      twinId,
      folder,
      sourceType,
      title,
      sourceUri,
      storageKey,
      fileSizeBytes,
      mimeType,
      rawContent: rawContent.slice(0, 100000),
      contentHash,
      status: "processing",
      chunkCount: 0,
      metadata: { storedInNeonStorage: storedInObjectStorage },
    })
    .returning();

  const result = await indexSourceContent({
    db,
    ownerId: userId,
    sourceId: created.id,
    twinId,
    title,
    sourceUri,
    rawContent,
  });

  const [updated] = await db
    .select()
    .from(knowledgeSources)
    .where(eq(knowledgeSources.id, created.id))
    .limit(1);

  return NextResponse.json(
    {
      source: mapKnowledgeSource(updated || created),
      indexing: result,
      storedInObjectStorage,
    },
    { status: 201 }
  );
}
