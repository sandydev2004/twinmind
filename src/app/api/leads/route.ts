import { NextResponse, type NextRequest } from "next/server";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { leads } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { mapLead } from "@/lib/db/mappers";
import { toCsv } from "@/lib/utils";

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  const status = searchParams.get("status");
  const format = searchParams.get("format");

  const filters = [eq(leads.ownerId, auth.ctx.userId)];
  if (status && ["new", "contacted", "qualified", "archived"].includes(status)) {
    filters.push(eq(leads.status, status));
  }
  if (q) {
    const safeQ = q.replace(/[%_]/g, "").trim();
    if (safeQ) {
      const cond = or(
        ilike(leads.name, `%${safeQ}%`),
        ilike(leads.email, `%${safeQ}%`),
        ilike(leads.enquiry, `%${safeQ}%`)
      );
      if (cond) filters.push(cond);
    }
  }

  const rows = await auth.ctx.db
    .select()
    .from(leads)
    .where(and(...filters))
    .orderBy(desc(leads.createdAt))
    .limit(500);

  const mapped = rows.map(mapLead);

  if (format === "csv") {
    const csv = toCsv(
      ["Name", "Email", "Phone", "Enquiry", "Status", "Score", "Intent", "Consent Given", "Consent At", "Conversation ID", "Created At"],
      mapped.map((r) => [
        r.name,
        r.email,
        r.phone || "",
        r.enquiry,
        r.status,
        r.score ?? 0,
        r.intent_level || "low",
        r.consent_given ? "Yes" : "No",
        r.consent_at,
        r.conversation_id || "",
        r.created_at,
      ])
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="twinmind-leads.csv"`,
      },
    });
  }

  return NextResponse.json({ leads: mapped });
}
