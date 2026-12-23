import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { profiles, workflowExecutions, workflows } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const [wfRows, execRows] = await Promise.all([
    auth.ctx.db
      .select({
        id: workflows.id,
        name: workflows.name,
        triggerType: workflows.triggerType,
        ownerEmail: profiles.email,
        isActive: workflows.isActive,
        runCount: workflows.runCount,
        lastRunAt: workflows.lastRunAt,
      })
      .from(workflows)
      .leftJoin(profiles, eq(workflows.ownerId, profiles.id))
      .orderBy(desc(workflows.createdAt))
      .limit(200),
    auth.ctx.db
      .select({
        id: workflowExecutions.id,
        workflowId: workflowExecutions.workflowId,
        status: workflowExecutions.status,
        retryCount: workflowExecutions.retryCount,
        errorMessage: workflowExecutions.errorMessage,
        startedAt: workflowExecutions.startedAt,
      })
      .from(workflowExecutions)
      .orderBy(desc(workflowExecutions.startedAt))
      .limit(100),
  ]);

  const statusCounts = { completed: 0, awaiting_approval: 0, failed: 0, running: 0, pending: 0 };
  for (const e of execRows) {
    if (e.status in statusCounts) {
      statusCounts[e.status as keyof typeof statusCounts] += 1;
    }
  }

  return NextResponse.json({
    summary: {
      totalWorkflows: wfRows.length,
      activeWorkflows: wfRows.filter((w) => w.isActive).length,
      totalExecutions: execRows.length,
      ...statusCounts,
    },
    workflows: wfRows.map((w) => ({
      id: w.id,
      name: w.name,
      trigger_type: w.triggerType,
      owner_email: w.ownerEmail || "",
      is_active: w.isActive,
      run_count: w.runCount,
      last_run_at: w.lastRunAt ? w.lastRunAt.toISOString() : null,
    })),
    executions: execRows.map((e) => ({
      id: e.id,
      workflow_id: e.workflowId,
      status: e.status,
      retry_count: e.retryCount,
      error_message: e.errorMessage,
      started_at: e.startedAt.toISOString(),
    })),
  });
}
