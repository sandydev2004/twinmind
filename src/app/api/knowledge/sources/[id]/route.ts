import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { knowledgeChunks, knowledgeSources } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { sanitizeUntrustedText } from "@/lib/security/prompt-guard";
import { chunkText } from "@/lib/scanner/chunker";
import { generateEmbeddings } from "@/lib/ai/gemini";
import { deleteObject } from "@/lib/storage/neon-storage";
import { isGeminiConfigured, isNeonStorageConfigured } from "@/lib/env";
import { isValidUuid } from "@/lib/utils";
import { mapKnowledgeSource } from "@/lib/db/mappers";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid knowledge source ID." }, { status: 400 });
  }
  const { db, userId } = auth.ctx;

  const [source] = await db
    .select()
    .from(knowledgeSources)
    .where(and(eq(knowledgeSources.id, id), eq(knowledgeSources.ownerId, userId)))
    .limit(1);

  if (!source) {
    return NextResponse.json({ error: "Knowledge source not found." }, { status: 404 });
  }
  if (!source.rawContent) {
    return NextResponse.json({ error: "Source has no stored text to reprocess." }, { status: 400 });
  }
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error: "GEMINI_API_KEY is not configured. Cannot generate vector embeddings right now.",
        code: "GEMINI_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const sanitized = sanitizeUntrustedText(source.rawContent, 80000).sanitized;
  const chunks = chunkText(sanitized, { maxChars: 900, overlapChars: 150 }).slice(0, 60);

  try {
    const vectors = await generateEmbeddings(chunks.map((c) => c.content));

    await db
      .delete(knowledgeChunks)
      .where(and(eq(knowledgeChunks.sourceId, source.id), eq(knowledgeChunks.ownerId, userId)));

    await db.insert(knowledgeChunks).values(
      chunks.map((chunk, idx) => ({
        ownerId: userId,
        sourceId: source.id,
        twinId: source.twinId,
        websiteId: source.websiteId,
        pageId: null,
        chunkIndex: idx,
        content: chunk.content,
        tokenCount: chunk.tokenCount,
        sourceUrl: source.sourceUri || source.title,
        sourceTitle: source.title,
        metadata: { embedded: true },
        embedding: vectors[idx],
      }))
    );

    const [updated] = await db
      .update(knowledgeSources)
      .set({
        status: "indexed",
        errorMessage: null,
        chunkCount: chunks.length,
        lastSyncedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(knowledgeSources.id, source.id), eq(knowledgeSources.ownerId, userId)))
      .returning();

    return NextResponse.json({ source: mapKnowledgeSource(updated) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Reprocessing failed.";
    await db
      .update(knowledgeSources)
      .set({ status: "failed", errorMessage: msg, updatedAt: new Date() })
      .where(and(eq(knowledgeSources.id, source.id), eq(knowledgeSources.ownerId, userId)));
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid knowledge source ID." }, { status: 400 });
  }
  const { db, userId } = auth.ctx;

  const [source] = await db
    .select({ id: knowledgeSources.id, storageKey: knowledgeSources.storageKey })
    .from(knowledgeSources)
    .where(and(eq(knowledgeSources.id, id), eq(knowledgeSources.ownerId, userId)))
    .limit(1);

  if (source?.storageKey && isNeonStorageConfigured()) {
    try {
      await deleteObject(source.storageKey);
    } catch {
      // Non-fatal: still remove DB record so user deletion succeeds
    }
  }

  await db
    .delete(knowledgeSources)
    .where(and(eq(knowledgeSources.id, id), eq(knowledgeSources.ownerId, userId)));

  return NextResponse.json({ success: true });
}
