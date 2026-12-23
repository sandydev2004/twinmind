import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { chatbots, subscriptions } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { chatbotSchema } from "@/lib/validation/schemas";
import { canUseCustomBranding } from "@/lib/billing/plans";
import { isValidUuid } from "@/lib/utils";
import { mapChatbot } from "@/lib/db/mappers";
import type { PlanTier } from "@/lib/types/database";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid chatbot ID." }, { status: 400 });
  }
  const [bot] = await auth.ctx.db
    .select()
    .from(chatbots)
    .where(and(eq(chatbots.id, id), eq(chatbots.ownerId, auth.ctx.userId)))
    .limit(1);

  if (!bot) {
    return NextResponse.json({ error: "Chatbot not found." }, { status: 404 });
  }
  return NextResponse.json({ chatbot: mapChatbot(bot) });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid chatbot ID." }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  const parsed = chatbotSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid chatbot update." },
      { status: 400 }
    );
  }

  const [sub] = await auth.ctx.db
    .select({ plan: subscriptions.plan })
    .from(subscriptions)
    .where(eq(subscriptions.userId, auth.ctx.userId))
    .limit(1);

  const plan = (sub?.plan || "free") as PlanTier;
  const d = parsed.data;

  const patch: Partial<typeof chatbots.$inferInsert> = { updatedAt: new Date() };
  if (d.website_id !== undefined) patch.websiteId = d.website_id;
  if (d.twin_id !== undefined) patch.twinId = d.twin_id || null;
  if (d.name !== undefined) patch.name = d.name;
  if (d.business_name !== undefined) patch.businessName = d.business_name;
  if (d.welcome_message !== undefined) patch.welcomeMessage = d.welcome_message;
  if (d.primary_color !== undefined) {
    patch.primaryColor = canUseCustomBranding(plan) ? d.primary_color : "#2563eb";
  }
  if (d.icon !== undefined) patch.icon = d.icon;
  if (d.position !== undefined) patch.position = d.position;
  if (d.language !== undefined) patch.language = d.language;
  if (d.tone !== undefined) patch.tone = d.tone;
  if (d.suggested_questions !== undefined) patch.suggestedQuestions = d.suggested_questions;
  if (d.human_support_contact !== undefined) {
    patch.humanSupportContact = d.human_support_contact || null;
  }
  if (d.lead_capture_enabled !== undefined) patch.leadCaptureEnabled = d.lead_capture_enabled;
  if (d.consent_text !== undefined) patch.consentText = d.consent_text;
  if (d.allowed_origins !== undefined) patch.allowedOrigins = d.allowed_origins;
  if (d.is_active !== undefined) patch.isActive = d.is_active;

  const [updated] = await auth.ctx.db
    .update(chatbots)
    .set(patch)
    .where(and(eq(chatbots.id, id), eq(chatbots.ownerId, auth.ctx.userId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Chatbot not found or update failed." }, { status: 404 });
  }
  return NextResponse.json({ chatbot: mapChatbot(updated) });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid chatbot ID." }, { status: 400 });
  }
  await auth.ctx.db
    .delete(chatbots)
    .where(and(eq(chatbots.id, id), eq(chatbots.ownerId, auth.ctx.userId)));

  return NextResponse.json({ success: true });
}
