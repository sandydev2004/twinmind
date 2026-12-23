import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, subscriptions } from "@/db";
import { verifyStripeWebhookSignature } from "@/lib/billing/providers";
import { isNeonDatabaseConfigured } from "@/lib/env";
import type { PlanTier } from "@/lib/types/database";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !isNeonDatabaseConfigured()) {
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

  const db = getDb();
  const obj = event.data.object;
  const userId = obj.metadata?.user_id;
  const plan = obj.metadata?.plan as PlanTier | undefined;

  if (
    event.type === "checkout.session.completed" &&
    userId &&
    plan &&
    ["starter", "pro", "business", "enterprise"].includes(plan)
  ) {
    const [existing] = await db
      .select({ billingHistory: subscriptions.billingHistory })
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);

    const history = Array.isArray(existing?.billingHistory) ? existing.billingHistory : [];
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

    await db
      .update(subscriptions)
      .set({
        plan,
        status: "active",
        provider: "stripe",
        providerCustomerId: obj.customer || null,
        providerSubscriptionId: obj.subscription || null,
        currentPeriodStart: new Date(),
        currentPeriodEnd: nextMonth,
        cancelAtPeriodEnd: false,
        billingHistory: [entry, ...history].slice(0, 50),
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.userId, userId));
  }

  if (event.type === "customer.subscription.deleted" && obj.id) {
    await db
      .update(subscriptions)
      .set({
        plan: "free",
        status: "canceled",
        cancelAtPeriodEnd: false,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.providerSubscriptionId, obj.id));
  }

  return NextResponse.json({ received: true });
}
