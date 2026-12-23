import { NextResponse } from "next/server";
import { and, isNotNull, lte, ne } from "drizzle-orm";
import { getDb, websites } from "@/db";
import { isNeonDatabaseConfigured } from "@/lib/env";
import { runFullWebsiteScan } from "@/lib/scanner/crawler";
import { mapWebsite } from "@/lib/db/mappers";

export const maxDuration = 60;

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized cron trigger." }, { status: 401 });
  }

  if (!isNeonDatabaseConfigured()) {
    return NextResponse.json({ error: "Neon database not configured." }, { status: 503 });
  }

  const db = getDb();
  const dueWebsites = await db
    .select()
    .from(websites)
    .where(
      and(
        ne(websites.rescanSchedule, "manual"),
        isNotNull(websites.verifiedAt),
        lte(websites.nextScanAt, new Date())
      )
    )
    .limit(5);

  const results = [];
  for (const site of dueWebsites) {
    const res = await runFullWebsiteScan(mapWebsite(site));
    results.push({ websiteId: site.id, hostname: site.hostname, status: res.status });
  }

  return NextResponse.json({ processed: results.length, results });
}
