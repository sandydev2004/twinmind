import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { executeWorkflowSchema } from "@/lib/validation/schemas";
import { executeWorkflowSteps } from "@/lib/workflows/engine";
import { getAiProvider } from "@/lib/ai/provider";
import { isGeminiConfigured } from "@/lib/env";
import type { WorkflowStep } from "@/lib/types/database";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const body = await request.json().catch(() => ({}));
  const parsed = executeWorkflowSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid execution payload." },
      { status: 400 }
    );
  }

  const { supabase, userId } = auth.ctx;
  const { data: workflow, error: wfErr } = await supabase
    .from("workflows")
    .select("*")
    .eq("id", id)
    .eq("owner_id", userId)
    .single();

  if (wfErr || !workflow) {
    return NextResponse.json({ error: "Workflow not found." }, { status: 404 });
  }

  let retryCount = 0;
  if (parsed.data.retryExecutionId) {
    const { data: prev } = await supabase
      .from("workflow_executions")
      .select("retry_count")
      .eq("id", parsed.data.retryExecutionId)
      .eq("owner_id", userId)
      .single();
    retryCount = (prev?.retry_count || 0) + 1;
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

  const result = await executeWorkflowSteps((workflow.steps || []) as WorkflowStep[], {
    workflowName: workflow.name,
    triggerPayload: parsed.data.payload,
    approved: parsed.data.approved === true,
    runAiStep,
  });

  const nowIso = new Date().toISOString();
  const { data: execution } = await supabase
    .from("workflow_executions")
    .insert({
      workflow_id: workflow.id,
      owner_id: userId,
      status: result.status,
      trigger_payload: parsed.data.payload,
      step_logs: result.stepLogs,
      error_message: result.errorMessage || null,
      retry_count: retryCount,
      started_at: nowIso,
      completed_at: result.status === "awaiting_approval" ? null : nowIso,
    })
    .select("*")
    .single();

  await supabase
    .from("workflows")
    .update({
      last_run_at: nowIso,
      run_count: (workflow.run_count || 0) + 1,
    })
    .eq("id", workflow.id);

  if (result.notificationsToCreate.length > 0) {
    await supabase.from("notifications").insert(
      result.notificationsToCreate.map((n) => ({
        owner_id: userId,
        type: n.type,
        title: n.title,
        body: n.body,
        link_url: "/dashboard/automations",
      }))
    );
  }

  return NextResponse.json({
    execution,
    status: result.status,
    stepLogs: result.stepLogs,
    errorMessage: result.errorMessage || null,
  });
}
