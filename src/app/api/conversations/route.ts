import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { toCsv } from "@/lib/utils";

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  const unansweredOnly = searchParams.get("unanswered") === "true";
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const format = searchParams.get("format");

  let query = auth.ctx.supabase
    .from("conversations")
    .select("*")
    .eq("owner_id", auth.ctx.userId)
    .order("last_message_at", { ascending: false })
    .limit(200);

  if (unansweredOnly) query = query.eq("has_unanswered", true);
  if (from) query = query.gte("started_at", new Date(from).toISOString());
  if (to) {
    const endDate = new Date(to);
    endDate.setHours(23, 59, 59, 999);
    query = query.lte("started_at", endDate.toISOString());
  }
  if (q) {
    const safeQ = q.replace(/[,()%]/g, " ").trim();
    if (safeQ) {
      query = query.ilike("title", `%${safeQ}%`);
    }
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Failed to load conversations." }, { status: 500 });
  }

  const rows = data || [];

  if (format === "csv") {
    const csv = toCsv(
      ["ID", "Title", "Language", "Messages", "Has Unanswered", "Lead Captured", "Started At", "Last Message At"],
      rows.map((r) => [
        r.id,
        r.title || "",
        r.language,
        r.message_count,
        r.has_unanswered ? "Yes" : "No",
        r.lead_captured ? "Yes" : "No",
        r.started_at,
        r.last_message_at,
      ])
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="twinmind-conversations.csv"`,
      },
    });
  }

  return NextResponse.json({ conversations: rows });
}
