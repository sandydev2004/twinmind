import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { PLAN_LIST, getPlanDefinition } from "@/lib/billing/plans";
import { isRazorpayConfigured, isStripeConfigured } from "@/lib/env";
import { getCurrentPeriodYm } from "@/lib/utils";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const periodYm = getCurrentPeriodYm();

  const [{ data: subscription }, { count: websiteCount }, { count: chatbotCount }, { data: usageRows }] =
    await Promise.all([
      auth.ctx.supabase
        .from("subscriptions")
        .select("*")
        .eq("user_id", auth.ctx.userId)
        .single(),
      auth.ctx.supabase
        .from("websites")
        .select("*", { count: "exact", head: true })
        .eq("owner_id", auth.ctx.userId),
      auth.ctx.supabase
        .from("chatbots")
        .select("*", { count: "exact", head: true })
        .eq("owner_id", auth.ctx.userId),
      auth.ctx.supabase
        .from("usage_logs")
        .select("quantity")
        .eq("user_id", auth.ctx.userId)
        .eq("event_type", "ai_message")
        .eq("period_ym", periodYm),
    ]);

  const currentPlan = getPlanDefinition((subscription?.plan || "free") as PlanTier);
  const messagesUsed = (usageRows || []).reduce(
    (sum, r) => sum + Number(r.quantity || 0),
    0
  );

  return NextResponse.json({
    subscription: subscription || {
      plan: "free",
      status: "active",
      provider: "none",
      cancel_at_period_end: false,
      billing_history: [],
    },
    currentPlan,
    plans: PLAN_LIST,
    usage: {
      periodYm,
      websitesUsed: websiteCount ?? 0,
      chatbotsUsed: chatbotCount ?? 0,
      messagesUsed,
    },
    providers: {
      stripe: isStripeConfigured(),
      razorpay: isRazorpayConfigured(),
    },
  });
}
