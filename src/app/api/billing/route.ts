import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { chatbots, subscriptions, usageLogs, websites } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { PLAN_LIST, getPlanDefinition } from "@/lib/billing/plans";
import { isRazorpayConfigured, isStripeConfigured } from "@/lib/env";
import { mapSubscription } from "@/lib/db/mappers";
import { getCurrentPeriodYm } from "@/lib/utils";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { db, userId } = auth.ctx;
  const periodYm = getCurrentPeriodYm();

  const [[sub], [websiteCount], [chatbotCount], usageRows] = await Promise.all([
    db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(websites)
      .where(eq(websites.ownerId, userId)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(chatbots)
      .where(eq(chatbots.ownerId, userId)),
    db
      .select({ quantity: usageLogs.quantity })
      .from(usageLogs)
      .where(
        and(
          eq(usageLogs.userId, userId),
          eq(usageLogs.eventType, "ai_message"),
          eq(usageLogs.periodYm, periodYm)
        )
      ),
  ]);

  const currentPlan = getPlanDefinition((sub?.plan || "free") as PlanTier);
  const messagesUsed = usageRows.reduce((sum, r) => sum + Number(r.quantity || 0), 0);

  return NextResponse.json({
    subscription: sub
      ? mapSubscription(sub)
      : {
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
      websitesUsed: websiteCount?.count ?? 0,
      chatbotsUsed: chatbotCount?.count ?? 0,
      messagesUsed,
    },
    providers: {
      stripe: isStripeConfigured(),
      razorpay: isRazorpayConfigured(),
    },
  });
}
