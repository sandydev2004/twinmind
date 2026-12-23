import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { toCsv } from "@/lib/utils";

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  const status = searchParams.get("status");
  const format = searchParams.get("format");

  let query = auth.ctx.supabase
    .from("leads")
    .select("*")
    .eq("owner_id", auth.ctx.userId)
    .order("created_at", { ascending: false })
    .limit(500);

  if (status && ["new", "contacted", "qualified", "archived"].includes(status)) {
    query = query.eq("status", status);
  }
  if (q) {
    const safeQ = q.replace(/[,()%]/g, " ").trim();
    if (safeQ) {
      query = query.or(`name.ilike.%${safeQ}%,email.ilike.%${safeQ}%,enquiry.ilike.%${safeQ}%`);
    }
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Failed to load leads." }, { status: 500 });
  }

  const rows = data || [];

  if (format === "csv") {
    const csv = toCsv(
      ["Name", "Email", "Phone", "Enquiry", "Status", "Score", "Intent", "Consent Given", "Consent At", "Conversation ID", "Created At"],
      rows.map((r) => [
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

  return NextResponse.json({ leads: rows });
}
