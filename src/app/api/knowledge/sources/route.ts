import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { manualKnowledgeSourceSchema } from "@/lib/validation/schemas";
import { extractDocumentText } from "@/lib/security/file-upload";
import { sanitizeUntrustedText } from "@/lib/security/prompt-guard";
import { chunkText } from "@/lib/scanner/chunker";
import { generateEmbeddings } from "@/lib/ai/gemini";
import { isGeminiConfigured } from "@/lib/env";

async function indexSourceContent(params: {
  supabase: SupabaseClient;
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
    await params.supabase
      .from("knowledge_sources")
      .update({
        status: "failed",
        error_message: "No indexable text chunks could be produced from this content.",
        chunk_count: 0,
      })
      .eq("id", params.sourceId)
      .eq("owner_id", params.ownerId);
    return { status: "failed", chunkCount: 0, errorMessage: "No indexable text found." };
  }

  // Clear previous chunks if reprocessing
  await params.supabase
    .from("knowledge_chunks")
    .delete()
    .eq("source_id", params.sourceId)
    .eq("owner_id", params.ownerId);

  if (!isGeminiConfigured()) {
    // Store raw text chunks honestly without pretending vector embeddings succeeded
    const rows = chunks.map((chunk, idx) => ({
      owner_id: params.ownerId,
      source_id: params.sourceId,
      twin_id: params.twinId,
      website_id: null,
      page_id: null,
      chunk_index: idx,
      content: chunk.content,
      token_count: chunk.tokenCount,
      source_url: params.sourceUri,
      source_title: params.title,
      metadata: { embedded: false, reason: "GEMINI_API_KEY missing" },
      embedding: null,
    }));
    await params.supabase.from("knowledge_chunks").insert(rows);

    const msg =
      "Content extracted and saved, but GEMINI_API_KEY is not configured so pgvector embeddings could not be generated. Configure the key and click Reprocess.";
    await params.supabase
      .from("knowledge_sources")
      .update({
        status: "failed",
        error_message: msg,
        chunk_count: rows.length,
        last_synced_at: new Date().toISOString(),
      })
      .eq("id", params.sourceId)
      .eq("owner_id", params.ownerId);

    return { status: "failed", chunkCount: rows.length, errorMessage: msg };
  }

  try {
    const vectors = await generateEmbeddings(chunks.map((c) => c.content));
    const rows = chunks.map((chunk, idx) => ({
      owner_id: params.ownerId,
      source_id: params.sourceId,
      twin_id: params.twinId,
      website_id: null,
      page_id: null,
      chunk_index: idx,
      content: chunk.content,
      token_count: chunk.tokenCount,
      source_url: params.sourceUri,
      source_title: params.title,
      metadata: { embedded: true },
      embedding: vectors[idx],
    }));

    const { error: insertErr } = await params.supabase.from("knowledge_chunks").insert(rows);
    if (insertErr) {
      throw new Error(insertErr.message);
    }

    await params.supabase
      .from("knowledge_sources")
      .update({
        status: "indexed",
        error_message: null,
        chunk_count: rows.length,
        last_synced_at: new Date().toISOString(),
      })
      .eq("id", params.sourceId)
      .eq("owner_id", params.ownerId);

    return { status: "indexed", chunkCount: rows.length, errorMessage: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to generate embeddings.";
    await params.supabase
      .from("knowledge_sources")
      .update({
        status: "failed",
        error_message: msg,
        last_synced_at: new Date().toISOString(),
      })
      .eq("id", params.sourceId)
      .eq("owner_id", params.ownerId);
    return { status: "failed", chunkCount: 0, errorMessage: msg };
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const folder = searchParams.get("folder")?.trim();
  const twinId = searchParams.get("twinId")?.trim();

  let query = auth.ctx.supabase
    .from("knowledge_sources")
    .select(
      "id, owner_id, twin_id, website_id, folder, source_type, title, source_uri, file_size_bytes, mime_type, chunk_count, status, error_message, last_synced_at, metadata, created_at, updated_at"
    )
    .eq("owner_id", auth.ctx.userId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (folder) query = query.eq("folder", folder);
  if (twinId) query = query.eq("twin_id", twinId);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Failed to load knowledge sources." }, { status: 500 });
  }
  return NextResponse.json({ sources: data || [] });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const contentType = request.headers.get("content-type") || "";
  const { supabase, userId } = auth.ctx;

  let title = "";
  let folder = "General";
  let sourceType: "pdf" | "docx" | "txt" | "faq" | "catalogue" | "business_info" | "manual" = "manual";
  let twinId: string | null = null;
  let rawContent = "";
  let fileSizeBytes: number | null = null;
  let mimeType: string | null = null;
  let sourceUri = "";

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
    sourceUri = `upload://${file.name}`;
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

  const { data: created, error: createErr } = await supabase
    .from("knowledge_sources")
    .insert({
      owner_id: userId,
      twin_id: twinId,
      folder,
      source_type: sourceType,
      title,
      source_uri: sourceUri,
      file_size_bytes: fileSizeBytes,
      mime_type: mimeType,
      raw_content: rawContent.slice(0, 100000),
      content_hash: contentHash,
      status: "processing",
      chunk_count: 0,
    })
    .select("*")
    .single();

  if (createErr || !created) {
    return NextResponse.json({ error: "Failed to save knowledge source." }, { status: 500 });
  }

  const result = await indexSourceContent({
    supabase,
    ownerId: userId,
    sourceId: created.id,
    twinId,
    title,
    sourceUri,
    rawContent,
  });

  const { data: updated } = await supabase
    .from("knowledge_sources")
    .select("*")
    .eq("id", created.id)
    .single();

  return NextResponse.json(
    {
      source: updated || created,
      indexing: result,
    },
    { status: 201 }
  );
}
