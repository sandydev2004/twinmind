/**
 * Centralized environment inspection (Neon + Better Auth + Object Storage + Gemini + Billing).
 * Never logs or exposes secret values to the client.
 */

export function getAppUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export function isNeonDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL;
  return Boolean(
    url &&
      /^postgres(ql)?:\/\//.test(url) &&
      !url.includes("your-neon-host")
  );
}

export function isNeonAuthConfigured(): boolean {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  return Boolean(
    baseUrl &&
      /^https?:\/\//.test(baseUrl) &&
      !baseUrl.includes("your-neon-auth-url") &&
      secret &&
      secret.length >= 32
  );
}

export function isNeonStorageConfigured(): boolean {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3 || process.env.NEON_STORAGE_ENDPOINT;
  const bucket = process.env.AWS_S3_BUCKET_NAME || process.env.NEON_STORAGE_BUCKET;
  const accessKey = process.env.AWS_ACCESS_KEY_ID;
  const secretKey = process.env.AWS_SECRET_ACCESS_KEY;
  return Boolean(endpoint && bucket && accessKey && secretKey);
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && !key.includes("your-gemini-api-key") && key.length > 10);
}

export function getGeminiModels(): { chatModel: string; embeddingModel: string } {
  return {
    chatModel: process.env.GEMINI_CHAT_MODEL || "gemini-3.1-flash-lite",
    embeddingModel: process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001",
  };
}

export function isGoogleOAuthEnabled(): boolean {
  return process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED === "true";
}

export function isStripeConfigured(): boolean {
  return Boolean(
    process.env.STRIPE_SECRET_KEY &&
      process.env.STRIPE_PRO_PRICE_ID &&
      process.env.STRIPE_BUSINESS_PRICE_ID
  );
}

export function isRazorpayConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_SECRET &&
      process.env.RAZORPAY_PRO_PLAN_ID &&
      process.env.RAZORPAY_BUSINESS_PLAN_ID
  );
}

export function getIntegrationReadiness() {
  return {
    neonDatabase: isNeonDatabaseConfigured(),
    neonAuth: isNeonAuthConfigured(),
    neonStorage: isNeonStorageConfigured(),
    gemini: isGeminiConfigured(),
    googleOAuth: isGoogleOAuthEnabled(),
    stripe: isStripeConfigured(),
    razorpay: isRazorpayConfigured(),
    cronSecret: Boolean(process.env.CRON_SECRET && process.env.CRON_SECRET.length >= 16),
  };
}
