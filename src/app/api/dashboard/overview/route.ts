import { NextResponse } from "next/server";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import {
  conversations,
  leads,
  messages,
  subscriptions,
  usageLogs,
  websites,
} from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { getPlanDefinition } from "@/lib/billing/plans";
import { getCurrentPeriodYm } from "@/lib/utils";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { db, userId } = auth.ctx;
  const periodYm = getCurrentPeriodYm();
  const fourteenDaysAgo = new Date();
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
  fourteenDaysAgo.setHours(0, 0, 0, 0);

  const [
    websiteRows,
    [conversationsCount],
    assistantRows,
    [unansweredCount],
    [leadsCount],
    usageRows,
    [sub],
    recentConvRows,
    chartConvRows,
  ] = await Promise.all([
    db
      .select({
        id: websites.id,
        display_name: websites.displayName,
        hostname: websites.hostname,
        scan_status: websites.scanStatus,
        scan_progress: websites.scanProgress,
        pages_scanned: websites.pagesScanned,
        pages_failed: websites.pagesFailed,
        verified_at: websites.verifiedAt,
        last_scan_at: websites.lastScanAt,
      })
      .from(websites)
      .where(eq(websites.ownerId, userId))
      .orderBy(desc(websites.createdAt)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(conversations)
      .where(eq(conversations.ownerId, userId)),
    db
      .select({
        latencyMs: messages.latencyMs,
        confidence: messages.confidence,
        isUnanswered: messages.isUnanswered,
      })
      .from(messages)
      .where(and(eq(messages.ownerId, userId), eq(messages.role, "assistant"))),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(messages)
      .where(
        and(
          eq(messages.ownerId, userId),
          eq(messages.role, "assistant"),
          eq(messages.isUnanswered, true)
        )
      ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(leads)
      .where(eq(leads.ownerId, userId)),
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
    db
      .select({ plan: subscriptions.plan, status: subscriptions.status })
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1),
    db
      .select({
        id: conversations.id,
        title: conversations.title,
        message_count: conversations.messageCount,
        has_unanswered: conversations.hasUnanswered,
        lead_captured: conversations.leadCaptured,
        last_message_at: conversations.lastMessageAt,
        language: conversations.language,
        website_id: conversations.websiteId,
      })
      .from(conversations)
      .where(eq(conversations.ownerId, userId))
      .orderBy(desc(conversations.lastMessageAt))
      .limit(6),
    db
      .select({
        startedAt: conversations.startedAt,
        hasUnanswered: conversations.hasUnanswered,
      })
      .from(conversations)
      .where(
        and(eq(conversations.ownerId, userId), gte(conversations.startedAt, fourteenDaysAgo))
      ),
  ]);

  const totalAnswered = assistantRows.filter((m) => !m.isUnanswered).length;
  const avgLatencyMs =
    assistantRows.length > 0
      ? Math.round(
          assistantRows.reduce((sum, m) => sum + Number(m.latencyMs || 0), 0) /
            assistantRows.length
        )
      : 0;
  const confidenceRows = assistantRows.filter((m) => typeof m.confidence === "number");
  const avgConfidence =
    confidenceRows.length > 0
      ? Math.round(
          (confidenceRows.reduce((sum, m) => sum + Number(m.confidence || 0), 0) /
            confidenceRows.length) *
            100
        )
      : 0;

  const monthlyUsed = usageRows.reduce((sum, row) => sum + Number(row.quantity || 0), 0);
  const plan = getPlanDefinition((sub?.plan || "free") as PlanTier);

  const buckets = new Map<string, { date: string; conversations: number; unanswered: number }>();
  for (let i = 0; i < 14; i++) {
    const d = new Date(fourteenDaysAgo);
    d.setDate(d.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, {
      date: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      conversations: 0,
      unanswered: 0,
    });
  }

  for (const row of chartConvRows) {
    const key = row.startedAt.toISOString().slice(0, 10);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.conversations += 1;
      if (row.hasUnanswered) bucket.unanswered += 1;
    }
  }

  return NextResponse.json({
    stats: {
      totalWebsites: websiteRows.length,
      totalConversations: conversationsCount?.count ?? 0,
      aiQuestionsAnswered: totalAnswered,
      unansweredQuestions: unansweredCount?.count ?? 0,
      leadsGenerated: leadsCount?.count ?? 0,
      monthlyUsage: monthlyUsed,
      monthlyLimit: plan.limits.maxMessagesPerMonth,
      plan: plan.id,
      planName: plan.name,
    },
    performance: {
      avgLatencyMs,
      avgConfidence,
      resolutionRate:
        assistantRows.length > 0
          ? Math.round((totalAnswered / assistantRows.length) * 100)
          : 0,
    },
    chart: Array.from(buckets.values()),
    recentConversations: recentConvRows.map((c) => ({
      ...c,
      last_message_at: c.last_message_at.toISOString(),
    })),
    websites: websiteRows.map((w) => ({
      ...w,
      verified_at: w.verified_at ? w.verified_at.toISOString() : null,
      last_scan_at: w.last_scan_at ? w.last_scan_at.toISOString() : null,
    })),
  });
}
