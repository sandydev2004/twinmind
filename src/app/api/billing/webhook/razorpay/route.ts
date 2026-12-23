import { NextResponse } from "next/server";
import { verifyRazorpayWebhookSignature } from "@/lib/billing/providers";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/env";
import type { PlanTier } from "@/lib/types/database";

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Webhook not configured." }, { status: 503 });
  }

  const payload = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(payload, signature, secret)) {
    return NextResponse.json({ error: "Invalid Razorpay signature." }, { status: 400 });
  }

  const event = JSON.parse(payload) as {
    event: string;
    payload?: {
      subscription?: {
        entity?: {
          id?: string;
          notes?: { user_id?: string; plan?: string };
        };
      };
      payment?: {
        entity?: {
          id?: string;
          amount?: number;
          currency?: string;
        };
      };
    };
  };

  const admin = createAdminClient();
  const subEntity = event.payload?.subscription?.entity;
  const userId = subEntity?.notes?.user_id;
  const plan = subEntity?.notes?.plan as PlanTier | undefined;

  if (
    (event.event === "subscription.activated" || event.event === "subscription.charged") &&
    userId &&
    plan &&
    ["starter", "pro", "business", "enterprise"].includes(plan)
  ) {
    const { data: existing } = await admin
      .from("subscriptions")
      .select("billing_history")
      .eq("user_id", userId)
      .single();

    const history = Array.isArray(existing?.billing_history) ? existing.billing_history : [];
    const payment = event.payload?.payment?.entity;
    const entry = payment
      ? {
          id: payment.id || `rzp_${Date.now()}`,
          date: new Date().toISOString(),
          amount: (payment.amount || 0) / 100,
          currency: payment.currency || "INR",
          plan,
          status: "paid",
          provider: "razorpay",
        }
      : null;

    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1);

    await admin
      .from("subscriptions")
      .update({
        plan,
        status: "active",
        provider: "razorpay",
        provider_subscription_id: subEntity?.id || null,
        current_period_start: new Date().toISOString(),
        current_period_end: nextMonth.toISOString(),
        cancel_at_period_end: false,
        billing_history: entry ? [entry, ...history].slice(0, 50) : history,
      })
      .eq("user_id", userId);
  }

  if (event.event === "subscription.cancelled" && subEntity?.id) {
    await admin
      .from("subscriptions")
      .update({
        plan: "free",
        status: "canceled",
        cancel_at_period_end: false,
      })
      .eq("provider_subscription_id", subEntity.id);
  }

  return NextResponse.json({ received: true });
}
