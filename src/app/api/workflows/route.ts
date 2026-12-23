import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { workflowSchema } from "@/lib/validation/schemas";
import { canAddWorkflow, getPlanDefinition } from "@/lib/billing/plans";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const [wfRes, execRes] = await Promise.all([
    auth.ctx.supabase
      .from("workflows")
      .select("*")
      .eq("owner_id", auth.ctx.userId)
      .order("created_at", { ascending: false }),
    auth.ctx.supabase
      .from("workflow_executions")
      .select("*")
      .eq("owner_id", auth.ctx.userId)
      .order("started_at", { ascending: false })
      .limit(40),
  ]);

  if (wfRes.error) {
    return NextResponse.json({ error: "Failed to load workflows." }, { status: 500 });
  }

  return NextResponse.json({
    workflows: wfRes.data || [],
    executions: execRes.data || [],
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

  const { supabase, userId } = auth.ctx;
  const [{ data: sub }, { count }] = await Promise.all([
    supabase.from("subscriptions").select("plan").eq("user_id", userId).single(),
    supabase
      .from("workflows")
      .select("*", { count: "exact", head: true })
      .eq("owner_id", userId),
  ]);

  const plan = (sub?.plan || "free") as PlanTier;
  if (!canAddWorkflow(plan, count || 0)) {
    const def = getPlanDefinition(plan);
    return NextResponse.json(
      {
        error: `Your ${def.name} plan allows up to ${def.limits.maxWorkflows} workflow(s). Upgrade to add more.`,
        code: "PLAN_LIMIT_REACHED",
      },
      { status: 403 }
    );
  }

  const { data, error } = await supabase
    .from("workflows")
    .insert({
      owner_id: userId,
      name: parsed.data.name,
      description: parsed.data.description,
      twin_id: parsed.data.twin_id || null,
      trigger_type: parsed.data.trigger_type,
      trigger_config: parsed.data.trigger_config,
      steps: parsed.data.steps,
      is_active: parsed.data.is_active,
    })
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Could not create workflow." }, { status: 500 });
  }

  return NextResponse.json({ workflow: data }, { status: 201 });
}
