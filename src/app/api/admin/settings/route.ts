import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/auth-guard";
import { getGeminiModels, getIntegrationReadiness } from "@/lib/env";
import { PLAN_LIST } from "@/lib/billing/plans";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  return NextResponse.json({
    platform: {
      appName: "TwinMind AI",
      appUrlConfigured: Boolean(process.env.NEXT_PUBLIC_APP_URL),
      databaseEngine: "Neon PostgreSQL + pgvector",
      authEngine: "Neon Managed Better Auth",
      orm: "Drizzle ORM",
      storageEngine: "Neon Object Storage (S3-compatible)",
      models: getGeminiModels(),
      nodeEnv: process.env.NODE_ENV || "development",
    },
    integrations: getIntegrationReadiness(),
    plans: PLAN_LIST,
  });
}
