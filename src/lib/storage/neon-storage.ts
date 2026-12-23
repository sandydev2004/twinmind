import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { isNeonStorageConfigured } from "@/lib/env";

let cachedClient: S3Client | null = null;

export class StorageConfigurationError extends Error {
  code = "NEON_STORAGE_NOT_CONFIGURED";
  constructor(
    message = "Neon Object Storage is not configured. Set AWS_ENDPOINT_URL_S3, AWS_S3_BUCKET_NAME, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY."
  ) {
    super(message);
    this.name = "StorageConfigurationError";
  }
}

function getStorageConfig() {
  if (!isNeonStorageConfigured()) {
    throw new StorageConfigurationError();
  }
  return {
    endpoint: process.env.AWS_ENDPOINT_URL_S3 || process.env.NEON_STORAGE_ENDPOINT!,
    bucket: process.env.AWS_S3_BUCKET_NAME || process.env.NEON_STORAGE_BUCKET!,
    region: process.env.AWS_REGION || "us-east-1",
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  };
}

export function getS3Client(): S3Client {
  if (!cachedClient) {
    const cfg = getStorageConfig();
    cachedClient = new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
      forcePathStyle: true,
    });
  }
  return cachedClient;
}

export function buildUserStorageKey(ownerId: string, fileName: string): string {
  const safeName = fileName
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  const safeOwner = ownerId.replace(/[^a-zA-Z0-9_-]/g, "");
  return `users/${safeOwner}/documents/${Date.now()}-${safeName || "file"}`;
}

export async function uploadObject(params: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<{ key: string; bucket: string }> {
  const cfg = getStorageConfig();
  const client = getS3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
    })
  );
  return { key: params.key, bucket: cfg.bucket };
}

export async function createPresignedUploadUrl(params: {
  key: string;
  contentType: string;
  expiresInSeconds?: number;
}): Promise<{ uploadUrl: string; key: string; bucket: string }> {
  const cfg = getStorageConfig();
  const client = getS3Client();
  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: params.key,
      ContentType: params.contentType,
    }),
    { expiresIn: params.expiresInSeconds ?? 300 }
  );
  return { uploadUrl, key: params.key, bucket: cfg.bucket };
}

export async function createPresignedDownloadUrl(
  key: string,
  expiresInSeconds = 300
): Promise<string> {
  const cfg = getStorageConfig();
  const client = getS3Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: cfg.bucket, Key: key }),
    { expiresIn: expiresInSeconds }
  );
}

export async function deleteObject(key: string): Promise<void> {
  const cfg = getStorageConfig();
  const client = getS3Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
    })
  );
}
