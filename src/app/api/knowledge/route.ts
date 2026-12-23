import { NextResponse, type NextRequest } from "next/server";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { knowledgeChunks } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { isValidUuid } from "@/lib/utils";
import { mapKnowledgeChunk } from "@/lib/db/mappers";

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const websiteId = searchParams.get("websiteId");
  const q = searchParams.get("q")?.trim() || "";

  const filters = [eq(knowledgeChunks.ownerId, auth.ctx.userId)];
  if (websiteId && !isValidUuid(websiteId)) {
    return NextResponse.json({ error: "Invalid website ID." }, { status: 400 });
  }
  if (websiteId) filters.push(eq(knowledgeChunks.websiteId, websiteId));
  if (q) {
    const safeQ = q.replace(/[%_]/g, "").trim();
    if (safeQ) {
      const cond = or(
        ilike(knowledgeChunks.content, `%${safeQ}%`),
        ilike(knowledgeChunks.sourceTitle, `%${safeQ}%`),
        ilike(knowledgeChunks.sourceUrl, `%${safeQ}%`)
      );
      if (cond) filters.push(cond);
    }
  }

  const rows = await auth.ctx.db
    .select({
      id: knowledgeChunks.id,
      websiteId: knowledgeChunks.websiteId,
      sourceId: knowledgeChunks.sourceId,
      twinId: knowledgeChunks.twinId,
      pageId: knowledgeChunks.pageId,
      ownerId: knowledgeChunks.ownerId,
      chunkIndex: knowledgeChunks.chunkIndex,
      content: knowledgeChunks.content,
      tokenCount: knowledgeChunks.tokenCount,
      sourceUrl: knowledgeChunks.sourceUrl,
      sourceTitle: knowledgeChunks.sourceTitle,
      metadata: knowledgeChunks.metadata,
      createdAt: knowledgeChunks.createdAt,
    })
    .from(knowledgeChunks)
    .where(and(...filters))
    .orderBy(desc(knowledgeChunks.createdAt))
    .limit(100);

  return NextResponse.json({ chunks: rows.map(mapKnowledgeChunk) });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id || !isValidUuid(id)) {
    return NextResponse.json({ error: "Valid chunk ID is required." }, { status: 400 });
  }

  await auth.ctx.db
    .delete(knowledgeChunks)
    .where(and(eq(knowledgeChunks.id, id), eq(knowledgeChunks.ownerId, auth.ctx.userId)));

  return NextResponse.json({ success: true });
}
