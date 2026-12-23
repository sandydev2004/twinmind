import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { chatbots, subscriptions, websites } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { chatbotSchema } from "@/lib/validation/schemas";
import { canAddChatbot, canUseCustomBranding, getPlanDefinition } from "@/lib/billing/plans";
import { mapChatbot } from "@/lib/db/mappers";
import { generateToken } from "@/lib/utils";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select()
    .from(chatbots)
    .where(eq(chatbots.ownerId, auth.ctx.userId))
    .orderBy(desc(chatbots.createdAt));

  return NextResponse.json({ chatbots: rows.map(mapChatbot) });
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

  const [website] = await auth.ctx.db
    .select({ id: websites.id, normalizedOrigin: websites.normalizedOrigin })
    .from(websites)
    .where(
      and(eq(websites.id, parsed.data.website_id), eq(websites.ownerId, auth.ctx.userId))
    )
    .limit(1);

  if (!website) {
    return NextResponse.json({ error: "Selected website was not found." }, { status: 404 });
  }

  const [[sub], [botCount]] = await Promise.all([
    auth.ctx.db
      .select({ plan: subscriptions.plan })
      .from(subscriptions)
      .where(eq(subscriptions.userId, auth.ctx.userId))
      .limit(1),
    auth.ctx.db
      .select({ count: sql<number>`count(*)::int` })
      .from(chatbots)
      .where(eq(chatbots.ownerId, auth.ctx.userId)),
  ]);

  const plan = (sub?.plan || "free") as PlanTier;
  const planDef = getPlanDefinition(plan);

  if (!canAddChatbot(plan, botCount?.count ?? 0)) {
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
      : [website.normalizedOrigin];

  const [created] = await auth.ctx.db
    .insert(chatbots)
    .values({
      ownerId: auth.ctx.userId,
      websiteId: website.id,
      twinId: parsed.data.twin_id || null,
      publicBotId,
      name: parsed.data.name,
      businessName: parsed.data.business_name,
      welcomeMessage: parsed.data.welcome_message,
      primaryColor,
      icon: parsed.data.icon,
      position: parsed.data.position,
      language: parsed.data.language,
      tone: parsed.data.tone,
      suggestedQuestions: parsed.data.suggested_questions,
      humanSupportContact: parsed.data.human_support_contact || null,
      leadCaptureEnabled: parsed.data.lead_capture_enabled,
      consentText: parsed.data.consent_text,
      allowedOrigins,
      isActive: parsed.data.is_active,
    })
    .returning();

  return NextResponse.json({ chatbot: mapChatbot(created) }, { status: 201 });
}
