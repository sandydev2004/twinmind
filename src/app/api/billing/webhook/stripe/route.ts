import { NextResponse } from "next/server";
import { verifyStripeWebhookSignature } from "@/lib/billing/providers";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/env";
import type { PlanTier } from "@/lib/types/database";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Webhook not configured." }, { status: 503 });
  }

  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!verifyStripeWebhookSignature(payload, signature, secret)) {
    return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  const event = JSON.parse(payload) as {
    type: string;
    data: {
      object: {
        id?: string;
        customer?: string;
        subscription?: string;
        amount_total?: number;
        currency?: string;
        metadata?: { user_id?: string; plan?: string };
      };
    };
  };

  const admin = createAdminClient();
  const obj = event.data.object;
  const userId = obj.metadata?.user_id;
  const plan = obj.metadata?.plan as PlanTier | undefined;

  if (event.type === "checkout.session.completed" && userId && plan && ["starter", "pro", "business", "enterprise"].includes(plan)) {
    const { data: existing } = await admin
      .from("subscriptions")
      .select("billing_history")
      .eq("user_id", userId)
      .single();

    const history = Array.isArray(existing?.billing_history) ? existing.billing_history : [];
    const entry = {
      id: obj.id || `stripe_${Date.now()}`,
      date: new Date().toISOString(),
      amount: (obj.amount_total || 0) / 100,
      currency: (obj.currency || "usd").toUpperCase(),
      plan,
      status: "paid",
      provider: "stripe",
    };

    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1);

    await admin
      .from("subscriptions")
      .update({
        plan,
        status: "active",
        provider: "stripe",
        provider_customer_id: obj.customer || null,
        provider_subscription_id: obj.subscription || null,
        current_period_start: new Date().toISOString(),
        current_period_end: nextMonth.toISOString(),
        cancel_at_period_end: false,
        billing_history: [entry, ...history].slice(0, 50),
      })
      .eq("user_id", userId);
  }

  if (event.type === "customer.subscription.deleted" && obj.id) {
    await admin
      .from("subscriptions")
      .update({
        plan: "free",
        status: "canceled",
        cancel_at_period_end: false,
      })
      .eq("provider_subscription_id", obj.id);
  }

  return NextResponse.json({ received: true });
}
