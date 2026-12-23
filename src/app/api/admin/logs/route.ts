import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { adminLogs } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { mapAdminLog } from "@/lib/db/mappers";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select()
    .from(adminLogs)
    .orderBy(desc(adminLogs.createdAt))
    .limit(200);

  return NextResponse.json({ logs: rows.map(mapAdminLog) });
}
