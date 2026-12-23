import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { getPlanDefinition } from "@/lib/billing/plans";
import { getCurrentPeriodYm } from "@/lib/utils";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { supabase, userId } = auth.ctx;
  const periodYm = getCurrentPeriodYm();
  const fourteenDaysAgo = new Date();
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
  fourteenDaysAgo.setHours(0, 0, 0, 0);

  const [
    websitesRes,
    conversationsRes,
    assistantMsgsRes,
    unansweredMsgsRes,
    leadsRes,
    usageRes,
    subscriptionRes,
    recentConvRes,
    chartConvRes,
  ] = await Promise.all([
    supabase
      .from("websites")
      .select("id, display_name, hostname, scan_status, scan_progress, pages_scanned, pages_failed, verified_at, last_scan_at")
      .eq("owner_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("conversations")
      .select("*", { count: "exact", head: true })
      .eq("owner_id", userId),
    supabase
      .from("messages")
      .select("latency_ms, confidence, is_unanswered")
      .eq("owner_id", userId)
      .eq("role", "assistant"),
    supabase
      .from("messages")
      .select("*", { count: "exact", head: true })
      .eq("owner_id", userId)
      .eq("role", "assistant")
      .eq("is_unanswered", true),
    supabase
      .from("leads")
      .select("*", { count: "exact", head: true })
      .eq("owner_id", userId),
    supabase
      .from("usage_logs")
      .select("quantity")
      .eq("user_id", userId)
      .eq("event_type", "ai_message")
      .eq("period_ym", periodYm),
    supabase
      .from("subscriptions")
      .select("plan, status")
      .eq("user_id", userId)
      .single(),
    supabase
      .from("conversations")
      .select("id, title, message_count, has_unanswered, lead_captured, last_message_at, language, website_id")
      .eq("owner_id", userId)
      .order("last_message_at", { ascending: false })
      .limit(6),
    supabase
      .from("conversations")
      .select("started_at, has_unanswered")
      .eq("owner_id", userId)
      .gte("started_at", fourteenDaysAgo.toISOString()),
  ]);

  const assistantRows = assistantMsgsRes.data || [];
  const totalAnswered = assistantRows.filter((m) => !m.is_unanswered).length;
  const avgLatencyMs =
    assistantRows.length > 0
      ? Math.round(
          assistantRows.reduce((sum, m) => sum + Number(m.latency_ms || 0), 0) /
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

  const monthlyUsed = (usageRes.data || []).reduce(
    (sum, row) => sum + Number(row.quantity || 0),
    0
  );
  const plan = getPlanDefinition((subscriptionRes.data?.plan || "free") as PlanTier);

  // Build 14-day series strictly from database rows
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

  for (const row of chartConvRes.data || []) {
    const key = String(row.started_at).slice(0, 10);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.conversations += 1;
      if (row.has_unanswered) bucket.unanswered += 1;
    }
  }

  return NextResponse.json({
    stats: {
      totalWebsites: (websitesRes.data || []).length,
      totalConversations: conversationsRes.count ?? 0,
      aiQuestionsAnswered: totalAnswered,
      unansweredQuestions: unansweredMsgsRes.count ?? 0,
      leadsGenerated: leadsRes.count ?? 0,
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
    recentConversations: recentConvRes.data || [],
    websites: websitesRes.data || [],
  });
}
