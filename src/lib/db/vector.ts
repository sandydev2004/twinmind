import { and, cosineDistance, eq, inArray, isNotNull, or, sql, asc } from "drizzle-orm";
import { getDb, knowledgeChunks } from "@/db";
import type { RetrievedChunk } from "@/lib/ai/gemini";

/**
 * Semantic pgvector search scoped strictly to a verified website.
 */
export async function matchWebsiteKnowledgeChunks(params: {
  queryEmbedding: number[];
  websiteId: string;
  matchThreshold?: number;
  matchCount?: number;
}): Promise<RetrievedChunk[]> {
  const db = getDb();
  const threshold = params.matchThreshold ?? 0.3;
  const limit = Math.min(Math.max(params.matchCount ?? 6, 1), 20);
  const distance = cosineDistance(knowledgeChunks.embedding, params.queryEmbedding);
  const similarity = sql<number>`1 - (${distance})`;

  const rows = await db
    .select({
      id: knowledgeChunks.id,
      content: knowledgeChunks.content,
      source_url: knowledgeChunks.sourceUrl,
      source_title: knowledgeChunks.sourceTitle,
      similarity,
    })
    .from(knowledgeChunks)
    .where(
      and(
        eq(knowledgeChunks.websiteId, params.websiteId),
        isNotNull(knowledgeChunks.embedding),
        sql`1 - (${distance}) >= ${threshold}`
      )
    )
    .orderBy(asc(distance))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    content: r.content,
    source_url: r.source_url,
    source_title: r.source_title,
    similarity: Number(r.similarity ?? 0),
  }));
}

/**
 * Semantic pgvector search scoped strictly to an authenticated owner,
 * optionally filtered to a Digital Twin and/or connected websites.
 */
export async function matchOwnerKnowledgeChunks(params: {
  queryEmbedding: number[];
  ownerId: string;
  twinId?: string | null;
  websiteIds?: string[] | null;
  matchThreshold?: number;
  matchCount?: number;
}): Promise<RetrievedChunk[]> {
  const db = getDb();
  const threshold = params.matchThreshold ?? 0.3;
  const limit = Math.min(Math.max(params.matchCount ?? 6, 1), 20);
  const distance = cosineDistance(knowledgeChunks.embedding, params.queryEmbedding);
  const similarity = sql<number>`1 - (${distance})`;

  const scopeFilters = [];
  if (params.twinId) {
    scopeFilters.push(eq(knowledgeChunks.twinId, params.twinId));
  }
  if (params.websiteIds && params.websiteIds.length > 0) {
    scopeFilters.push(inArray(knowledgeChunks.websiteId, params.websiteIds));
  }

  const rows = await db
    .select({
      id: knowledgeChunks.id,
      content: knowledgeChunks.content,
      source_url: knowledgeChunks.sourceUrl,
      source_title: knowledgeChunks.sourceTitle,
      similarity,
    })
    .from(knowledgeChunks)
    .where(
      and(
        eq(knowledgeChunks.ownerId, params.ownerId),
        isNotNull(knowledgeChunks.embedding),
        scopeFilters.length > 0 ? or(...scopeFilters) : undefined,
        sql`1 - (${distance}) >= ${threshold}`
      )
    )
    .orderBy(asc(distance))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    content: r.content,
    source_url: r.source_url,
    source_title: r.source_title,
    similarity: Number(r.similarity ?? 0),
  }));
}
