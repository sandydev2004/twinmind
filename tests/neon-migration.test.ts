import { describe, it, expect } from "vitest";
import {
  getIntegrationReadiness,
  isNeonAuthConfigured,
  isNeonDatabaseConfigured,
  isNeonStorageConfigured,
} from "@/lib/env";
import { buildUserStorageKey } from "@/lib/storage/neon-storage";
import { GET as presignGET } from "@/app/api/auth/[...path]/route";
import { POST as storagePresignPOST } from "@/app/api/storage/presign/route";

describe("Neon Migration Readiness & Security", () => {
  it("detects Neon PostgreSQL, Managed Better Auth, and Object Storage env readiness accurately", () => {
    const origDb = process.env.DATABASE_URL;
    const origAuthUrl = process.env.NEON_AUTH_BASE_URL;
    const origAuthSecret = process.env.NEON_AUTH_COOKIE_SECRET;
    const origS3 = process.env.AWS_ENDPOINT_URL_S3;

    try {
      delete process.env.DATABASE_URL;
      delete process.env.NEON_AUTH_BASE_URL;
      delete process.env.NEON_AUTH_COOKIE_SECRET;
      delete process.env.AWS_ENDPOINT_URL_S3;

      expect(isNeonDatabaseConfigured()).toBe(false);
      expect(isNeonAuthConfigured()).toBe(false);
      expect(isNeonStorageConfigured()).toBe(false);

      const readiness = getIntegrationReadiness();
      expect(readiness).toHaveProperty("neonDatabase", false);
      expect(readiness).toHaveProperty("neonAuth", false);
      expect(readiness).toHaveProperty("neonStorage", false);

      process.env.DATABASE_URL = "postgresql://user:pass@ep-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require";
      process.env.NEON_AUTH_BASE_URL = "https://ep.neonauth.us-east-1.aws.neon.tech/neondb/auth";
      process.env.NEON_AUTH_COOKIE_SECRET = "x".repeat(32);

      expect(isNeonDatabaseConfigured()).toBe(true);
      expect(isNeonAuthConfigured()).toBe(true);
    } finally {
      if (origDb !== undefined) process.env.DATABASE_URL = origDb;
      else delete process.env.DATABASE_URL;
      if (origAuthUrl !== undefined) process.env.NEON_AUTH_BASE_URL = origAuthUrl;
      else delete process.env.NEON_AUTH_BASE_URL;
      if (origAuthSecret !== undefined) process.env.NEON_AUTH_COOKIE_SECRET = origAuthSecret;
      else delete process.env.NEON_AUTH_COOKIE_SECRET;
      if (origS3 !== undefined) process.env.AWS_ENDPOINT_URL_S3 = origS3;
    }
  });

  it("sanitizes Neon Object Storage object keys per user namespace", () => {
    const key = buildUserStorageKey("user_123/../../evil", "Company Policy (2026)!.pdf");
    expect(key.startsWith("users/user_123evil/documents/")).toBe(true);
    expect(key).not.toContain("..");
    expect(key.endsWith(".pdf")).toBe(true);
  });

  it("fails closed (503) on auth proxy and storage presign routes when Neon env is missing", async () => {
    const origAuthUrl = process.env.NEON_AUTH_BASE_URL;
    const origDb = process.env.DATABASE_URL;
    delete process.env.NEON_AUTH_BASE_URL;
    delete process.env.DATABASE_URL;
    try {
      const authRes = await presignGET(
        new Request("http://localhost:3000/api/auth/get-session"),
        { params: Promise.resolve({ path: ["get-session"] }) }
      );
      expect(authRes.status).toBe(503);

      const storageRes = await storagePresignPOST(
        new Request("http://localhost:3000/api/storage/presign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: "faq.pdf",
            contentType: "application/pdf",
            sizeBytes: 1024,
          }),
        })
      );
      expect(storageRes.status).toBe(503);
    } finally {
      if (origAuthUrl !== undefined) process.env.NEON_AUTH_BASE_URL = origAuthUrl;
      if (origDb !== undefined) process.env.DATABASE_URL = origDb;
    }
  });
});
