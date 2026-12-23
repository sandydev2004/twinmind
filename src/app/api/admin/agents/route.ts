import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { aiAgents, profiles } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select({
      id: aiAgents.id,
      name: aiAgents.name,
      agentType: aiAgents.agentType,
      ownerEmail: profiles.email,
      permissions: aiAgents.permissions,
      requiresApprovalForExternal: aiAgents.requiresApprovalForExternal,
      isEnabled: aiAgents.isEnabled,
      createdAt: aiAgents.createdAt,
    })
    .from(aiAgents)
    .leftJoin(profiles, eq(aiAgents.ownerId, profiles.id))
    .orderBy(desc(aiAgents.createdAt))
    .limit(200);

  const byType: Record<string, number> = {};
  let enabledCount = 0;
  for (const r of rows) {
    byType[r.agentType] = (byType[r.agentType] || 0) + 1;
    if (r.isEnabled) enabledCount += 1;
  }

  return NextResponse.json({
    summary: {
      totalAgents: rows.length,
      enabledCount,
      pausedCount: rows.length - enabledCount,
      approvalEnforcedCount: rows.filter((r) => r.requiresApprovalForExternal).length,
    },
    byType,
    agents: rows.map((r) => ({
      id: r.id,
      name: r.name,
      agent_type: r.agentType,
      owner_email: r.ownerEmail || "",
      permissions: r.permissions || [],
      requires_approval_for_external: r.requiresApprovalForExternal,
      is_enabled: r.isEnabled,
      created_at: r.createdAt.toISOString(),
    })),
  });
}
