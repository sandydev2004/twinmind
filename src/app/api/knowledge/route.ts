import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const websiteId = searchParams.get("websiteId");
  const q = searchParams.get("q")?.trim() || "";

  let query = auth.ctx.supabase
    .from("knowledge_chunks")
    .select("id, website_id, page_id, chunk_index, content, token_count, source_url, source_title, metadata, created_at")
    .eq("owner_id", auth.ctx.userId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (websiteId) {
    query = query.eq("website_id", websiteId);
  }
  if (q) {
    const safeQ = q.replace(/[,()%]/g, " ").trim();
    if (safeQ) {
      query = query.or(`content.ilike.%${safeQ}%,source_title.ilike.%${safeQ}%,source_url.ilike.%${safeQ}%`);
    }
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Failed to load knowledge chunks." }, { status: 500 });
  }

  return NextResponse.json({ chunks: data || [] });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Chunk ID is required." }, { status: 400 });
  }

  const { error } = await auth.ctx.supabase
    .from("knowledge_chunks")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId);

  if (error) {
    return NextResponse.json({ error: "Failed to delete knowledge chunk." }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
