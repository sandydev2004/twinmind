import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { notifications, workflowExecutions, workflows } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { executeWorkflowSchema } from "@/lib/validation/schemas";
import { executeWorkflowSteps } from "@/lib/workflows/engine";
import { getAiProvider } from "@/lib/ai/provider";
import { isGeminiConfigured } from "@/lib/env";
import { isValidUuid } from "@/lib/utils";
import { mapWorkflowExecution } from "@/lib/db/mappers";
import type { WorkflowStep } from "@/lib/types/database";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid workflow ID." }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = executeWorkflowSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid execution payload." },
      { status: 400 }
    );
  }

  const { db, userId } = auth.ctx;
  const [workflow] = await db
    .select()
    .from(workflows)
    .where(and(eq(workflows.id, id), eq(workflows.ownerId, userId)))
    .limit(1);

  if (!workflow) {
    return NextResponse.json({ error: "Workflow not found." }, { status: 404 });
  }

  let retryCount = 0;
  if (parsed.data.retryExecutionId) {
    const [prev] = await db
      .select({ retryCount: workflowExecutions.retryCount })
      .from(workflowExecutions)
      .where(
        and(
          eq(workflowExecutions.id, parsed.data.retryExecutionId),
          eq(workflowExecutions.ownerId, userId)
        )
      )
      .limit(1);
    retryCount = (prev?.retryCount || 0) + 1;
  }

  const runAiStep = isGeminiConfigured()
    ? async (prompt: string, contextText: string) => {
        const provider = getAiProvider("gemini");
        const res = await provider.generateText({
          systemInstruction:
            "You are executing a step inside a TwinMind AI workflow. Be concise, accurate, and do not invent facts.",
          messages: [{ role: "user", content: `${prompt}\n\nPAYLOAD:\n${contextText}` }],
          temperature: 0.2,
          maxOutputTokens: 500,
        });
        return res.text;
      }
    : undefined;

  const result = await executeWorkflowSteps(
    (workflow.steps || []) as unknown as WorkflowStep[],
    {
      workflowName: workflow.name,
      triggerPayload: parsed.data.payload,
      approved: parsed.data.approved === true,
      runAiStep,
    }
  );

  const now = new Date();
  const [execution] = await db
    .insert(workflowExecutions)
    .values({
      workflowId: workflow.id,
      ownerId: userId,
      status: result.status,
      triggerPayload: parsed.data.payload,
      stepLogs: result.stepLogs as unknown as Array<Record<string, unknown>>,
      errorMessage: result.errorMessage || null,
      retryCount,
      startedAt: now,
      completedAt: result.status === "awaiting_approval" ? null : now,
    })
    .returning();

  await db
    .update(workflows)
    .set({
      lastRunAt: now,
      runCount: (workflow.runCount || 0) + 1,
      updatedAt: now,
    })
    .where(eq(workflows.id, workflow.id));

  if (result.notificationsToCreate.length > 0) {
    await db.insert(notifications).values(
      result.notificationsToCreate.map((n) => ({
        ownerId: userId,
        type: n.type,
        title: n.title,
        body: n.body,
        linkUrl: "/dashboard/automations",
      }))
    );
  }

  return NextResponse.json({
    execution: execution ? mapWorkflowExecution(execution) : null,
    status: result.status,
    stepLogs: result.stepLogs,
    errorMessage: result.errorMessage || null,
  });
}
