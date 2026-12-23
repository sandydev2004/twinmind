import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { chatbotSchema } from "@/lib/validation/schemas";
import { canUseCustomBranding } from "@/lib/billing/plans";
import type { PlanTier } from "@/lib/types/database";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { data, error } = await auth.ctx.supabase
    .from("chatbots")
    .select("*")
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Chatbot not found." }, { status: 404 });
  }

  return NextResponse.json({ chatbot: data });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = chatbotSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid chatbot update." },
      { status: 400 }
    );
  }

  const { data: sub } = await auth.ctx.supabase
    .from("subscriptions")
    .select("plan")
    .eq("user_id", auth.ctx.userId)
    .single();

  const plan = (sub?.plan || "free") as PlanTier;
  const patch: Record<string, unknown> = { ...parsed.data };

  if (patch.primary_color && !canUseCustomBranding(plan)) {
    patch.primary_color = "#2563eb";
  }
  if (patch.human_support_contact === "") {
    patch.human_support_contact = null;
  }

  const { data, error } = await auth.ctx.supabase
    .from("chatbots")
    .update(patch)
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Chatbot not found or update failed." }, { status: 404 });
  }

  return NextResponse.json({ chatbot: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { error } = await auth.ctx.supabase
    .from("chatbots")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId);

  if (error) {
    return NextResponse.json({ error: "Failed to delete chatbot." }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
