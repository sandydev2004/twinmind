import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { runFullWebsiteScan } from "@/lib/scanner/crawler";
import type { Website } from "@/lib/types/database";

export const maxDuration = 60;

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized cron trigger." }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Supabase admin not configured." }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: dueWebsites, error } = await admin
    .from("websites")
    .select("*")
    .neq("rescan_schedule", "manual")
    .not("verified_at", "is", null)
    .lte("next_scan_at", new Date().toISOString())
    .limit(5);

  if (error) {
    return NextResponse.json({ error: "Failed to query scheduled rescans." }, { status: 500 });
  }

  const results = [];
  for (const site of dueWebsites || []) {
    const res = await runFullWebsiteScan(admin, site as Website);
    results.push({ websiteId: site.id, hostname: site.hostname, status: res.status });
  }

  return NextResponse.json({ processed: results.length, results });
}
