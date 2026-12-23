import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { abuseReports, adminLogs } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { adminUpdateAbuseSchema } from "@/lib/validation/schemas";
import { mapAbuseReport } from "@/lib/db/mappers";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select()
    .from(abuseReports)
    .orderBy(desc(abuseReports.createdAt))
    .limit(200);

  return NextResponse.json({ reports: rows.map(mapAbuseReport) });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const id = body?.id;
  const parsed = adminUpdateAbuseSchema.safeParse(body);
  if (!id || !parsed.success) {
    return NextResponse.json({ error: "Invalid abuse report update." }, { status: 400 });
  }

  const resolved = ["resolved", "dismissed"].includes(parsed.data.status);
  const [updated] = await auth.ctx.db
    .update(abuseReports)
    .set({
      status: parsed.data.status,
      resolvedBy: resolved ? auth.ctx.userId : null,
      resolvedAt: resolved ? new Date() : null,
    })
    .where(eq(abuseReports.id, String(id)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Abuse report not found." }, { status: 404 });
  }

  await auth.ctx.db.insert(adminLogs).values({
    actorId: auth.ctx.userId,
    action: "abuse_report.updated",
    targetType: "abuse_report",
    targetId: String(id),
    severity: "info",
    details: parsed.data,
  });

  return NextResponse.json({ report: mapAbuseReport(updated) });
}
