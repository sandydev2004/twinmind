import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/security/auth-guard";
import { validateUploadFile } from "@/lib/security/file-upload";
import {
  buildUserStorageKey,
  createPresignedUploadUrl,
  StorageConfigurationError,
} from "@/lib/storage/neon-storage";
import { isNeonStorageConfigured } from "@/lib/env";

const presignSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  contentType: z.string().trim().min(3).max(120),
  sizeBytes: z.number().int().positive(),
});

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  if (!isNeonStorageConfigured()) {
    return NextResponse.json(
      {
        error:
          "Neon Object Storage is not configured. Set AWS_ENDPOINT_URL_S3, AWS_S3_BUCKET_NAME, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY.",
        code: "NEON_STORAGE_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = presignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid presign request." },
      { status: 400 }
    );
  }

  const validation = validateUploadFile(parsed.data.fileName, parsed.data.sizeBytes);
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const key = buildUserStorageKey(auth.ctx.userId, parsed.data.fileName);
    const result = await createPresignedUploadUrl({
      key,
      contentType: parsed.data.contentType,
      expiresInSeconds: 300,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof StorageConfigurationError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    return NextResponse.json({ error: "Could not create upload URL." }, { status: 500 });
  }
}
