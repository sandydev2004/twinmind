import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { sanitizeUntrustedText } from "@/lib/security/prompt-guard";
import { chunkText } from "@/lib/scanner/chunker";
import { generateEmbeddings } from "@/lib/ai/gemini";
import { isGeminiConfigured } from "@/lib/env";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const { supabase, userId } = auth.ctx;

  const { data: source, error } = await supabase
    .from("knowledge_sources")
    .select("*")
    .eq("id", id)
    .eq("owner_id", userId)
    .single();

  if (error || !source) {
    return NextResponse.json({ error: "Knowledge source not found." }, { status: 404 });
  }

  if (!source.raw_content) {
    return NextResponse.json(
      { error: "Source has no stored text to reprocess." },
      { status: 400 }
    );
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

  const sanitized = sanitizeUntrustedText(source.raw_content, 80000).sanitized;
  const chunks = chunkText(sanitized, { maxChars: 900, overlapChars: 150 }).slice(0, 60);

  try {
    const vectors = await generateEmbeddings(chunks.map((c) => c.content));

    await supabase
      .from("knowledge_chunks")
      .delete()
      .eq("source_id", source.id)
      .eq("owner_id", userId);

    const rows = chunks.map((chunk, idx) => ({
      owner_id: userId,
      source_id: source.id,
      twin_id: source.twin_id,
      website_id: source.website_id,
      page_id: null,
      chunk_index: idx,
      content: chunk.content,
      token_count: chunk.tokenCount,
      source_url: source.source_uri || source.title,
      source_title: source.title,
      metadata: { embedded: true },
      embedding: vectors[idx],
    }));

    const { error: insertErr } = await supabase.from("knowledge_chunks").insert(rows);
    if (insertErr) throw new Error(insertErr.message);

    const { data: updated } = await supabase
      .from("knowledge_sources")
      .update({
        status: "indexed",
        error_message: null,
        chunk_count: rows.length,
        last_synced_at: new Date().toISOString(),
      })
      .eq("id", source.id)
      .eq("owner_id", userId)
      .select("*")
      .single();

    return NextResponse.json({ source: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Reprocessing failed.";
    await supabase
      .from("knowledge_sources")
      .update({ status: "failed", error_message: msg })
      .eq("id", source.id)
      .eq("owner_id", userId);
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

  const { error } = await auth.ctx.supabase
    .from("knowledge_sources")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId);

  if (error) {
    return NextResponse.json({ error: "Failed to delete knowledge source." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
