import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { chatbotSchema } from "@/lib/validation/schemas";
import { canAddChatbot, canUseCustomBranding, getPlanDefinition } from "@/lib/billing/plans";
import { generateToken } from "@/lib/utils";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.ctx.supabase
    .from("chatbots")
    .select("*")
    .eq("owner_id", auth.ctx.userId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Failed to load chatbots." }, { status: 500 });
  }

  return NextResponse.json({ chatbots: data || [] });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = chatbotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid chatbot configuration." },
      { status: 400 }
    );
  }

  // Ensure website belongs to this user
  const { data: website } = await auth.ctx.supabase
    .from("websites")
    .select("id, normalized_origin")
    .eq("id", parsed.data.website_id)
    .eq("owner_id", auth.ctx.userId)
    .single();

  if (!website) {
    return NextResponse.json({ error: "Selected website was not found." }, { status: 404 });
  }

  const [{ data: sub }, { count: botCount }] = await Promise.all([
    auth.ctx.supabase
      .from("subscriptions")
      .select("plan")
      .eq("user_id", auth.ctx.userId)
      .single(),
    auth.ctx.supabase
      .from("chatbots")
      .select("*", { count: "exact", head: true })
      .eq("owner_id", auth.ctx.userId),
  ]);

  const plan = (sub?.plan || "free") as PlanTier;
  const planDef = getPlanDefinition(plan);

  if (!canAddChatbot(plan, botCount ?? 0)) {
    return NextResponse.json(
      {
        error: `Your ${planDef.name} plan allows up to ${planDef.limits.maxChatbots} chatbot(s). Upgrade to create more.`,
        code: "PLAN_LIMIT_REACHED",
      },
      { status: 403 }
    );
  }

  const primaryColor = canUseCustomBranding(plan) ? parsed.data.primary_color : "#2563eb";
  const publicBotId = generateToken("tm_bot_", 12);

  const allowedOrigins =
    parsed.data.allowed_origins.length > 0
      ? parsed.data.allowed_origins
      : [website.normalized_origin];

  const { data: created, error } = await auth.ctx.supabase
    .from("chatbots")
    .insert({
      owner_id: auth.ctx.userId,
      website_id: website.id,
      public_bot_id: publicBotId,
      name: parsed.data.name,
      business_name: parsed.data.business_name,
      welcome_message: parsed.data.welcome_message,
      primary_color: primaryColor,
      icon: parsed.data.icon,
      position: parsed.data.position,
      language: parsed.data.language,
      tone: parsed.data.tone,
      suggested_questions: parsed.data.suggested_questions,
      human_support_contact: parsed.data.human_support_contact || null,
      lead_capture_enabled: parsed.data.lead_capture_enabled,
      consent_text: parsed.data.consent_text,
      allowed_origins: allowedOrigins,
      is_active: parsed.data.is_active,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to create chatbot." }, { status: 500 });
  }

  return NextResponse.json({ chatbot: created }, { status: 201 });
}
