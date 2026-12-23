import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { adminLogs, auditLogs } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { mapAdminLog } from "@/lib/db/mappers";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const [adminRows, auditRows] = await Promise.all([
    auth.ctx.db.select().from(adminLogs).orderBy(desc(adminLogs.createdAt)).limit(200),
    auth.ctx.db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(200),
  ]);

  return NextResponse.json({
    logs: adminRows.map(mapAdminLog),
    auditLogs: auditRows.map((a) => ({
      id: a.id,
      actor_id: a.actorId,
      organization_id: a.organizationId,
      action: a.action,
      resource_type: a.resourceType,
      resource_id: a.resourceId,
      metadata: a.metadata,
      created_at: a.createdAt.toISOString(),
    })),
  });
}
