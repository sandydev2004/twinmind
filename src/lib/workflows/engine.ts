import type { WorkflowStep, WorkflowStepLog } from "@/lib/types/database";

export interface WorkflowEvaluationResult {
  status: "completed" | "awaiting_approval" | "failed";
  stepLogs: WorkflowStepLog[];
  errorMessage?: string;
  notificationsToCreate: Array<{
    type: "workflow" | "approval" | "lead";
    title: string;
    body: string;
  }>;
  aiOutputs: string[];
}

export interface WorkflowExecutionContext {
  workflowName: string;
  triggerPayload: Record<string, unknown>;
  approved?: boolean;
  runAiStep?: (prompt: string, contextText: string) => Promise<string>;
}

/**
 * Evaluates a workflow condition safely (no eval / dynamic code execution).
 */
export function evaluateCondition(
  config: Record<string, unknown>,
  payload: Record<string, unknown>
): { matched: boolean; reason: string } {
  const field = String(config.field || "message");
  const operator = String(config.operator || "contains");
  const expected = String(config.value || "").toLowerCase();
  const actualRaw = payload[field];
  const actual = actualRaw === undefined || actualRaw === null ? "" : String(actualRaw).toLowerCase();

  if (!expected) {
    return { matched: true, reason: "No filter value configured; condition passed." };
  }

  switch (operator) {
    case "contains": {
      const ok = actual.includes(expected);
      return { matched: ok, reason: ok ? `Field "${field}" contains "${expected}".` : `Field "${field}" does not contain "${expected}".` };
    }
    case "equals": {
      const ok = actual === expected;
      return { matched: ok, reason: ok ? `Field "${field}" equals "${expected}".` : `Field "${field}" does not equal "${expected}".` };
    }
    case "not_contains": {
      const ok = !actual.includes(expected);
      return { matched: ok, reason: ok ? `Field "${field}" excludes "${expected}".` : `Field "${field}" unexpectedly contains "${expected}".` };
    }
    case "gte": {
      const a = Number(actualRaw);
      const b = Number(config.value);
      const ok = !Number.isNaN(a) && !Number.isNaN(b) && a >= b;
      return { matched: ok, reason: ok ? `${a} >= ${b}` : `${actualRaw} < ${config.value}` };
    }
    default:
      return { matched: false, reason: `Unsupported condition operator "${operator}".` };
  }
}

/**
 * Runs a sequence of workflow steps deterministically with strict approval gates.
 * External actions (email, webhook, CRM) NEVER pretend to succeed without approval and configuration.
 */
export async function executeWorkflowSteps(
  steps: WorkflowStep[],
  ctx: WorkflowExecutionContext
): Promise<WorkflowEvaluationResult> {
  const stepLogs: WorkflowStepLog[] = [];
  const notificationsToCreate: WorkflowEvaluationResult["notificationsToCreate"] = [];
  const aiOutputs: string[] = [];
  let conditionPassed = true;

  for (const step of steps) {
    const now = new Date().toISOString();

    if (!conditionPassed && step.type !== "trigger") {
      stepLogs.push({
        stepId: step.id,
        label: step.label,
        type: step.type,
        status: "skipped",
        detail: "Skipped because an earlier condition did not match.",
        at: now,
      });
      continue;
    }

    try {
      if (step.type === "trigger") {
        stepLogs.push({
          stepId: step.id,
          label: step.label,
          type: step.type,
          status: "completed",
          detail: "Trigger received.",
          at: now,
        });
      } else if (step.type === "condition") {
        const result = evaluateCondition(step.config, ctx.triggerPayload);
        conditionPassed = result.matched;
        stepLogs.push({
          stepId: step.id,
          label: step.label,
          type: step.type,
          status: result.matched ? "completed" : "skipped",
          detail: result.reason,
          at: now,
        });
      } else if (step.type === "ai_process") {
        const prompt = String(step.config.prompt || "Analyze the trigger payload concisely.");
        const contextText = JSON.stringify(ctx.triggerPayload);
        if (!ctx.runAiStep) {
          stepLogs.push({
            stepId: step.id,
            label: step.label,
            type: step.type,
            status: "failed",
            detail: "AI provider is not configured on this server (GEMINI_API_KEY missing).",
            at: now,
          });
          return {
            status: "failed",
            stepLogs,
            errorMessage: "AI step could not execute because GEMINI_API_KEY is not configured.",
            notificationsToCreate,
            aiOutputs,
          };
        }
        const output = await ctx.runAiStep(prompt, contextText);
        aiOutputs.push(output);
        stepLogs.push({
          stepId: step.id,
          label: step.label,
          type: step.type,
          status: "completed",
          detail: output.slice(0, 400),
          at: now,
        });
      } else if (step.type === "approval") {
        if (!ctx.approved) {
          const message = String(
            step.config.message || `Approval required before continuing workflow "${ctx.workflowName}".`
          );
          notificationsToCreate.push({
            type: "approval",
            title: `Approval Needed: ${ctx.workflowName}`,
            body: message,
          });
          stepLogs.push({
            stepId: step.id,
            label: step.label,
            type: step.type,
            status: "awaiting_approval",
            detail: message,
            at: now,
          });
          return {
            status: "awaiting_approval",
            stepLogs,
            notificationsToCreate,
            aiOutputs,
          };
        }
        stepLogs.push({
          stepId: step.id,
          label: step.label,
          type: step.type,
          status: "completed",
          detail: "Human approval granted.",
          at: now,
        });
      } else if (step.type === "notification") {
        const title = String(step.config.title || `Workflow: ${ctx.workflowName}`);
        const body =
          aiOutputs.length > 0
            ? aiOutputs[aiOutputs.length - 1].slice(0, 400)
            : String(step.config.body || `Triggered with payload keys: ${Object.keys(ctx.triggerPayload).join(", ")}`);
        notificationsToCreate.push({ type: "workflow", title, body });
        stepLogs.push({
          stepId: step.id,
          label: step.label,
          type: step.type,
          status: "completed",
          detail: `In-app notification queued: "${title}".`,
          at: now,
        });
      } else if (step.type === "action") {
        const actionType = String(step.config.actionType || "record_lead");
        if (actionType === "external_webhook" || actionType === "send_email" || actionType === "crm_sync") {
          stepLogs.push({
            stepId: step.id,
            label: step.label,
            type: step.type,
            status: "failed",
            detail: `External action "${actionType}" requires an authenticated integration and approval. No external request was fabricated.`,
            at: now,
          });
          return {
            status: "failed",
            stepLogs,
            errorMessage: `External action "${actionType}" is not connected to an authenticated provider.`,
            notificationsToCreate,
            aiOutputs,
          };
        }
        stepLogs.push({
          stepId: step.id,
          label: step.label,
          type: step.type,
          status: "completed",
          detail: `Internal action "${actionType}" recorded.`,
          at: now,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unexpected workflow step failure.";
      stepLogs.push({
        stepId: step.id,
        label: step.label,
        type: step.type,
        status: "failed",
        detail: msg,
        at: now,
      });
      return {
        status: "failed",
        stepLogs,
        errorMessage: msg,
        notificationsToCreate,
        aiOutputs,
      };
    }
  }

  return {
    status: "completed",
    stepLogs,
    notificationsToCreate,
    aiOutputs,
  };
}
