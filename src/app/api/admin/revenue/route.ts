import { NextResponse } from "next/server";
import { subscriptions } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { getPlanDefinition, PLAN_LIST } from "@/lib/billing/plans";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db.select().from(subscriptions);

  const byPlan: Record<PlanTier, { count: number; mrrUsd: number; mrrInr: number }> = {
    free: { count: 0, mrrUsd: 0, mrrInr: 0 },
    starter: { count: 0, mrrUsd: 0, mrrInr: 0 },
    pro: { count: 0, mrrUsd: 0, mrrInr: 0 },
    business: { count: 0, mrrUsd: 0, mrrInr: 0 },
    enterprise: { count: 0, mrrUsd: 0, mrrInr: 0 },
  };

  let activePaid = 0;
  let canceled = 0;
  let totalMrrUsd = 0;
  let totalRecordedPaymentsUsd = 0;
  let totalRecordedPaymentsInr = 0;
  const recentPayments: Array<{
    id: string;
    date: string;
    plan: string;
    provider: string;
    currency: string;
    amount: number;
    status: string;
  }> = [];

  for (const sub of rows) {
    const planDef = getPlanDefinition(sub.plan);
    const tier = planDef.id;
    byPlan[tier].count += 1;

    if (sub.status === "canceled") {
      canceled += 1;
    } else if (tier !== "free") {
      activePaid += 1;
      byPlan[tier].mrrUsd += planDef.priceUsdMonthly;
      byPlan[tier].mrrInr += planDef.priceInrMonthly;
      totalMrrUsd += planDef.priceUsdMonthly;
    }

    const history = Array.isArray(sub.billingHistory) ? sub.billingHistory : [];
    for (const item of history) {
      const amount = Number(item.amount || 0);
      const currency = String(item.currency || "USD").toUpperCase();
      if (item.status === "paid") {
        if (currency === "INR") totalRecordedPaymentsInr += amount;
        else totalRecordedPaymentsUsd += amount;
      }
      recentPayments.push({
        id: String(item.id || `${sub.id}_${Math.random()}`),
        date: String(item.date || sub.updatedAt.toISOString()),
        plan: String(item.plan || tier),
        provider: String(item.provider || sub.provider),
        currency,
        amount,
        status: String(item.status || "paid"),
      });
    }
  }

  recentPayments.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return NextResponse.json({
    summary: {
      totalSubscriptions: rows.length,
      activePaid,
      canceled,
      estimatedMrrUsd: totalMrrUsd,
      estimatedArrUsd: totalMrrUsd * 12,
      recordedPaymentsUsd: Number(totalRecordedPaymentsUsd.toFixed(2)),
      recordedPaymentsInr: Number(totalRecordedPaymentsInr.toFixed(2)),
    },
    planBreakdown: PLAN_LIST.map((p) => ({
      plan: p.name,
      tier: p.id,
      count: byPlan[p.id].count,
      mrrUsd: byPlan[p.id].mrrUsd,
      priceUsdMonthly: p.priceUsdMonthly,
    })),
    recentPayments: recentPayments.slice(0, 25),
  });
}
