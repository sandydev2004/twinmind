import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { knowledgeSources, profiles } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { isNeonStorageConfigured } from "@/lib/env";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select({
      id: knowledgeSources.id,
      title: knowledgeSources.title,
      sourceType: knowledgeSources.sourceType,
      folder: knowledgeSources.folder,
      storageKey: knowledgeSources.storageKey,
      fileSizeBytes: knowledgeSources.fileSizeBytes,
      status: knowledgeSources.status,
      chunkCount: knowledgeSources.chunkCount,
      ownerEmail: profiles.email,
      createdAt: knowledgeSources.createdAt,
    })
    .from(knowledgeSources)
    .leftJoin(profiles, eq(knowledgeSources.ownerId, profiles.id))
    .orderBy(desc(knowledgeSources.createdAt))
    .limit(200);

  let totalBytes = 0;
  let storedInObjectStorage = 0;
  let indexedCount = 0;
  let failedCount = 0;

  for (const r of rows) {
    totalBytes += Number(r.fileSizeBytes || 0);
    if (r.storageKey) storedInObjectStorage += 1;
    if (r.status === "indexed") indexedCount += 1;
    if (r.status === "failed") failedCount += 1;
  }

  return NextResponse.json({
    objectStorageConfigured: isNeonStorageConfigured(),
    bucketConfigured: Boolean(process.env.AWS_S3_BUCKET_NAME || process.env.NEON_STORAGE_BUCKET),
    summary: {
      totalSources: rows.length,
      totalBytes,
      storedInObjectStorage,
      indexedCount,
      failedCount,
    },
    sources: rows.map((r) => ({
      id: r.id,
      title: r.title,
      source_type: r.sourceType,
      folder: r.folder,
      has_storage_object: Boolean(r.storageKey),
      file_size_bytes: r.fileSizeBytes ?? 0,
      status: r.status,
      chunk_count: r.chunkCount,
      owner_email: r.ownerEmail || "",
      created_at: r.createdAt.toISOString(),
    })),
  });
}
