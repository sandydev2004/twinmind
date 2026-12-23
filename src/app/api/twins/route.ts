import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { digitalTwinSchema } from "@/lib/validation/schemas";
import { canAddDigitalTwin, getPlanDefinition } from "@/lib/billing/plans";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.ctx.supabase
    .from("digital_twins")
    .select("*")
    .eq("owner_id", auth.ctx.userId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Failed to load digital twins." }, { status: 500 });
  }

  return NextResponse.json({ twins: data || [] });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = digitalTwinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid Digital Twin configuration." },
      { status: 400 }
    );
  }

  const { supabase, userId } = auth.ctx;

  const [{ data: sub }, { count }] = await Promise.all([
    supabase.from("subscriptions").select("plan").eq("user_id", userId).single(),
    supabase
      .from("digital_twins")
      .select("*", { count: "exact", head: true })
      .eq("owner_id", userId),
  ]);

  const plan = (sub?.plan || "free") as PlanTier;
  if (!canAddDigitalTwin(plan, count || 0)) {
    const def = getPlanDefinition(plan);
    return NextResponse.json(
      {
        error: `Your ${def.name} plan allows up to ${def.limits.maxTwins} AI Digital Twin(s). Upgrade to create more.`,
        code: "PLAN_LIMIT_REACHED",
      },
      { status: 403 }
    );
  }

  const { data, error } = await supabase
    .from("digital_twins")
    .insert({
      owner_id: userId,
      name: parsed.data.name,
      avatar_url: parsed.data.avatar_url || null,
      business_identity: parsed.data.business_identity,
      personality: parsed.data.personality,
      instructions: parsed.data.instructions,
      response_style: parsed.data.response_style,
      language_preference: parsed.data.language_preference,
      greeting: parsed.data.greeting,
      response_boundaries: parsed.data.response_boundaries,
      ai_provider: "gemini",
      ai_model: parsed.data.ai_model,
      temperature: parsed.data.temperature,
      website_ids: parsed.data.website_ids,
      is_active: parsed.data.is_active,
    })
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Could not create Digital Twin." }, { status: 500 });
  }

  return NextResponse.json({ twin: data }, { status: 201 });
}
