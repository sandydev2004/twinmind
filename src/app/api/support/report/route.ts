import { NextResponse } from "next/server";
import { abuseReports } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { abuseReportSchema } from "@/lib/validation/schemas";
import { mapAbuseReport } from "@/lib/db/mappers";

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = abuseReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid report." },
      { status: 400 }
    );
  }

  const [created] = await auth.ctx.db
    .insert(abuseReports)
    .values({
      reporterId: auth.ctx.userId,
      websiteId: parsed.data.website_id || null,
      targetUrl: parsed.data.target_url || null,
      reason: parsed.data.reason,
      details: parsed.data.details || null,
      status: "open",
    })
    .returning();

  return NextResponse.json({ report: mapAbuseReport(created) }, { status: 201 });
}
