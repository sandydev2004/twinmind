import { NextResponse, type NextRequest } from "next/server";
import { and, desc, eq, gte, ilike, lte } from "drizzle-orm";
import { conversations } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { mapConversation } from "@/lib/db/mappers";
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

  const filters = [eq(conversations.ownerId, auth.ctx.userId)];
  if (unansweredOnly) filters.push(eq(conversations.hasUnanswered, true));
  if (from) filters.push(gte(conversations.startedAt, new Date(from)));
  if (to) {
    const endDate = new Date(to);
    endDate.setHours(23, 59, 59, 999);
    filters.push(lte(conversations.startedAt, endDate));
  }
  if (q) {
    const safeQ = q.replace(/[%_]/g, "").trim();
    if (safeQ) filters.push(ilike(conversations.title, `%${safeQ}%`));
  }

  const rows = await auth.ctx.db
    .select()
    .from(conversations)
    .where(and(...filters))
    .orderBy(desc(conversations.lastMessageAt))
    .limit(200);

  const mapped = rows.map(mapConversation);

  if (format === "csv") {
    const csv = toCsv(
      ["ID", "Title", "Language", "Messages", "Has Unanswered", "Lead Captured", "Started At", "Last Message At"],
      mapped.map((r) => [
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

  return NextResponse.json({ conversations: mapped });
}
