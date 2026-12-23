import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { runFullWebsiteScan } from "@/lib/scanner/crawler";
import type { Website } from "@/lib/types/database";

export const maxDuration = 60;

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Server requires SUPABASE_SERVICE_ROLE_KEY to run website scans." },
      { status: 503 }
    );
  }

  const rate = checkRateLimit(`scan:${auth.ctx.userId}`, 5, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Scan rate limit exceeded. Please wait before starting another scan." },
      { status: 429 }
    );
  }

  const { id } = await context.params;
  const { data: website, error } = await auth.ctx.supabase
    .from("websites")
    .select("*")
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .single();

  if (error || !website) {
    return NextResponse.json({ error: "Website not found." }, { status: 404 });
  }

  if (!website.verified_at) {
    return NextResponse.json(
      { error: "Please verify website ownership before enabling scanning." },
      { status: 403 }
    );
  }

  const inProgress = [
    "initializing",
    "discovering",
    "extracting",
    "processing",
    "embedding",
    "indexing",
  ].includes(website.scan_status);

  if (inProgress) {
    return NextResponse.json(
      { error: "A scan is already running for this website." },
      { status: 409 }
    );
  }

  const adminClient = createAdminClient();
  const result = await runFullWebsiteScan(adminClient, website as Website);

  const { data: refreshed } = await auth.ctx.supabase
    .from("websites")
    .select("*")
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .single();

  if (result.status === "failed") {
    return NextResponse.json(
      {
        error: result.error || "Website scan failed.",
        result,
        website: refreshed,
      },
      { status: 422 }
    );
  }

  return NextResponse.json({
    result,
    website: refreshed,
  });
}
