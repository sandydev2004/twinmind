import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { websites } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { runFullWebsiteScan } from "@/lib/scanner/crawler";
import { isValidUuid } from "@/lib/utils";
import { mapWebsite } from "@/lib/db/mappers";

export const maxDuration = 60;

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const rate = checkRateLimit(`scan:${auth.ctx.userId}`, 5, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Scan rate limit exceeded. Please wait before starting another scan." },
      { status: 429 }
    );
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid website ID." }, { status: 400 });
  }
  const [website] = await auth.ctx.db
    .select()
    .from(websites)
    .where(and(eq(websites.id, id), eq(websites.ownerId, auth.ctx.userId)))
    .limit(1);

  if (!website) {
    return NextResponse.json({ error: "Website not found." }, { status: 404 });
  }

  if (!website.verifiedAt) {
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
  ].includes(website.scanStatus);

  if (inProgress) {
    return NextResponse.json(
      { error: "A scan is already running for this website." },
      { status: 409 }
    );
  }

  const result = await runFullWebsiteScan(mapWebsite(website));

  const [refreshed] = await auth.ctx.db
    .select()
    .from(websites)
    .where(and(eq(websites.id, id), eq(websites.ownerId, auth.ctx.userId)))
    .limit(1);

  if (result.status === "failed") {
    return NextResponse.json(
      {
        error: result.error || "Website scan failed.",
        result,
        website: refreshed ? mapWebsite(refreshed) : null,
      },
      { status: 422 }
    );
  }

  return NextResponse.json({
    result,
    website: refreshed ? mapWebsite(refreshed) : null,
  });
}
