import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, subscriptions } from "@/db";
import { verifyRazorpayWebhookSignature } from "@/lib/billing/providers";
import { isNeonDatabaseConfigured } from "@/lib/env";
import type { PlanTier } from "@/lib/types/database";

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !isNeonDatabaseConfigured()) {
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

  const db = getDb();
  const subEntity = event.payload?.subscription?.entity;
  const userId = subEntity?.notes?.user_id;
  const plan = subEntity?.notes?.plan as PlanTier | undefined;

  if (
    (event.event === "subscription.activated" || event.event === "subscription.charged") &&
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

    await db
      .update(subscriptions)
      .set({
        plan,
        status: "active",
        provider: "razorpay",
        providerSubscriptionId: subEntity?.id || null,
        currentPeriodStart: new Date(),
        currentPeriodEnd: nextMonth,
        cancelAtPeriodEnd: false,
        billingHistory: entry ? [entry, ...history].slice(0, 50) : history,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.userId, userId));
  }

  if (event.event === "subscription.cancelled" && subEntity?.id) {
    await db
      .update(subscriptions)
      .set({
        plan: "free",
        status: "canceled",
        cancelAtPeriodEnd: false,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.providerSubscriptionId, subEntity.id));
  }

  return NextResponse.json({ received: true });
}
