import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { estimateGeminiCostUsd } from "@/lib/ai/provider";

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const daysParam = Number(searchParams.get("days") || "30");
  const rangeDays = [7, 14, 30, 90].includes(daysParam) ? daysParam : 30;

  const { supabase, userId } = auth.ctx;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - (rangeDays - 1));
  startDate.setHours(0, 0, 0, 0);

  const [userMsgsRes, assistantMsgsRes, unansweredRes, convsRes, leadsRes, insightsRes] =
    await Promise.all([
      supabase
        .from("messages")
        .select("content, is_unanswered, created_at")
        .eq("owner_id", userId)
        .eq("role", "user")
        .gte("created_at", startDate.toISOString())
        .order("created_at", { ascending: false })
        .limit(1000),
      supabase
        .from("messages")
        .select("latency_ms, feedback, token_usage, is_unanswered")
        .eq("owner_id", userId)
        .eq("role", "assistant")
        .gte("created_at", startDate.toISOString())
        .limit(1000),
      supabase
        .from("messages")
        .select("id, content, created_at, conversation_id")
        .eq("owner_id", userId)
        .eq("role", "user")
        .eq("is_unanswered", true)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("conversations")
        .select("started_at, language, has_unanswered, lead_captured, visitor_session_id")
        .eq("owner_id", userId)
        .gte("started_at", startDate.toISOString()),
      supabase
        .from("leads")
        .select("id, score, intent_level, status", { count: "exact" })
        .eq("owner_id", userId)
        .gte("created_at", startDate.toISOString()),
      supabase
        .from("ai_insights")
        .select("*")
        .eq("owner_id", userId)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

  // Compute exact normalized frequency of actual visitor questions
  const questionFreq = new Map<string, { question: string; count: number }>();
  for (const msg of userMsgsRes.data || []) {
    const clean = msg.content.replace(/\s+/g, " ").trim();
    const key = clean.toLowerCase();
    if (!key) continue;
    const prev = questionFreq.get(key);
    if (prev) prev.count += 1;
    else questionFreq.set(key, { question: clean.slice(0, 140), count: 1 });
  }

  const topQuestions = Array.from(questionFreq.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // Build date trend strictly from DB conversations
  const dayBuckets = new Map<
    string,
    { date: string; conversations: number; unanswered: number; leads: number }
  >();
  for (let i = 0; i < rangeDays; i++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    dayBuckets.set(key, {
      date: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      conversations: 0,
      unanswered: 0,
      leads: 0,
    });
  }

  const uniqueSessions = new Set<string>();
  const languageBreakdown: Record<string, number> = {};
  for (const c of convsRes.data || []) {
    if (c.visitor_session_id) uniqueSessions.add(String(c.visitor_session_id));
    const key = String(c.started_at).slice(0, 10);
    const b = dayBuckets.get(key);
    if (b) {
      b.conversations += 1;
      if (c.has_unanswered) b.unanswered += 1;
      if (c.lead_captured) b.leads += 1;
    }
    const lang = c.language || "en";
    languageBreakdown[lang] = (languageBreakdown[lang] || 0) + 1;
  }

  // Real token usage, cost, response latency & CSAT strictly from stored assistant messages
  const assistantRows = assistantMsgsRes.data || [];
  let promptTokens = 0;
  let candidatesTokens = 0;
  let latencySum = 0;
  let latencyCount = 0;
  let thumbsUp = 0;
  let thumbsDown = 0;

  for (const row of assistantRows) {
    if (typeof row.latency_ms === "number" && row.latency_ms > 0) {
      latencySum += row.latency_ms;
      latencyCount += 1;
    }
    if (row.feedback === "up") thumbsUp += 1;
    if (row.feedback === "down") thumbsDown += 1;
    const usage = (row.token_usage || {}) as Record<string, unknown>;
    promptTokens += Number(usage.promptTokens || 0);
    candidatesTokens += Number(usage.candidatesTokens || 0);
  }

  const totalFeedback = thumbsUp + thumbsDown;
  const csatPct = totalFeedback > 0 ? Math.round((thumbsUp / totalFeedback) * 100) : null;
  const totalConversations = (convsRes.data || []).length;
  const totalLeads = leadsRes.count ?? (leadsRes.data || []).length;
  const leadConversionPct =
    totalConversations > 0 ? Number(((totalLeads / totalConversations) * 100).toFixed(1)) : 0;

  return NextResponse.json({
    rangeDays,
    totalQuestions: (userMsgsRes.data || []).length,
    totalConversations30d: totalConversations,
    activeUsers: uniqueSessions.size,
    avgResponseTimeMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0,
    customerSatisfactionPct: csatPct,
    feedbackCounts: { up: thumbsUp, down: thumbsDown },
    totalLeads,
    leadConversionPct,
    tokenUsage: {
      promptTokens,
      candidatesTokens,
      totalTokens: promptTokens + candidatesTokens,
      estimatedCostUsd: estimateGeminiCostUsd(promptTokens, candidatesTokens),
    },
    topQuestions,
    unansweredQuestions: unansweredRes.data || [],
    trend30d: Array.from(dayBuckets.values()),
    languageBreakdown: Object.entries(languageBreakdown).map(([language, count]) => ({
      language: language === "hi" ? "Hindi" : "English",
      count,
    })),
    insights: insightsRes.data || [],
  });
}
