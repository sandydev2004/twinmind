import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { subscriptions, workflowExecutions, workflows } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { workflowSchema } from "@/lib/validation/schemas";
import { canAddWorkflow, getPlanDefinition } from "@/lib/billing/plans";
import { mapWorkflow, mapWorkflowExecution } from "@/lib/db/mappers";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const [wfRows, execRows] = await Promise.all([
    auth.ctx.db
      .select()
      .from(workflows)
      .where(eq(workflows.ownerId, auth.ctx.userId))
      .orderBy(desc(workflows.createdAt)),
    auth.ctx.db
      .select()
      .from(workflowExecutions)
      .where(eq(workflowExecutions.ownerId, auth.ctx.userId))
      .orderBy(desc(workflowExecutions.startedAt))
      .limit(40),
  ]);

  return NextResponse.json({
    workflows: wfRows.map(mapWorkflow),
    executions: execRows.map(mapWorkflowExecution),
  });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = workflowSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid workflow configuration." },
      { status: 400 }
    );
  }

  const { db, userId } = auth.ctx;
  const [[sub], [countRow]] = await Promise.all([
    db.select({ plan: subscriptions.plan }).from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(workflows)
      .where(eq(workflows.ownerId, userId)),
  ]);

  const plan = (sub?.plan || "free") as PlanTier;
  if (!canAddWorkflow(plan, countRow?.count ?? 0)) {
    const def = getPlanDefinition(plan);
    return NextResponse.json(
      {
        error: `Your ${def.name} plan allows up to ${def.limits.maxWorkflows} workflow(s). Upgrade to add more.`,
        code: "PLAN_LIMIT_REACHED",
      },
      { status: 403 }
    );
  }

  const [created] = await db
    .insert(workflows)
    .values({
      ownerId: userId,
      name: parsed.data.name,
      description: parsed.data.description,
      twinId: parsed.data.twin_id || null,
      triggerType: parsed.data.trigger_type,
      triggerConfig: parsed.data.trigger_config,
      steps: parsed.data.steps as unknown as Array<Record<string, unknown>>,
      isActive: parsed.data.is_active,
    })
    .returning();

  return NextResponse.json({ workflow: mapWorkflow(created) }, { status: 201 });
}
