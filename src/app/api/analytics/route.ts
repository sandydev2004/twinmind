import { NextResponse, type NextRequest } from "next/server";
import { and, desc, eq, gte } from "drizzle-orm";
import { aiInsights, conversations, leads, messages } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { estimateGeminiCostUsd } from "@/lib/ai/provider";
import { mapAiInsight } from "@/lib/db/mappers";

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const daysParam = Number(searchParams.get("days") || "30");
  const rangeDays = [7, 14, 30, 90].includes(daysParam) ? daysParam : 30;

  const { db, userId } = auth.ctx;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - (rangeDays - 1));
  startDate.setHours(0, 0, 0, 0);

  const [userMsgRows, assistantMsgRows, unansweredRows, convRows, leadRows, insightRows] =
    await Promise.all([
      db
        .select({
          content: messages.content,
          isUnanswered: messages.isUnanswered,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(
          and(
            eq(messages.ownerId, userId),
            eq(messages.role, "user"),
            gte(messages.createdAt, startDate)
          )
        )
        .orderBy(desc(messages.createdAt))
        .limit(1000),
      db
        .select({
          latencyMs: messages.latencyMs,
          feedback: messages.feedback,
          tokenUsage: messages.tokenUsage,
          isUnanswered: messages.isUnanswered,
        })
        .from(messages)
        .where(
          and(
            eq(messages.ownerId, userId),
            eq(messages.role, "assistant"),
            gte(messages.createdAt, startDate)
          )
        )
        .limit(1000),
      db
        .select({
          id: messages.id,
          content: messages.content,
          created_at: messages.createdAt,
          conversation_id: messages.conversationId,
        })
        .from(messages)
        .where(
          and(
            eq(messages.ownerId, userId),
            eq(messages.role, "user"),
            eq(messages.isUnanswered, true)
          )
        )
        .orderBy(desc(messages.createdAt))
        .limit(50),
      db
        .select({
          startedAt: conversations.startedAt,
          language: conversations.language,
          hasUnanswered: conversations.hasUnanswered,
          leadCaptured: conversations.leadCaptured,
          visitorSessionId: conversations.visitorSessionId,
        })
        .from(conversations)
        .where(and(eq(conversations.ownerId, userId), gte(conversations.startedAt, startDate))),
      db
        .select({ id: leads.id, score: leads.score })
        .from(leads)
        .where(and(eq(leads.ownerId, userId), gte(leads.createdAt, startDate))),
      db
        .select()
        .from(aiInsights)
        .where(eq(aiInsights.ownerId, userId))
        .orderBy(desc(aiInsights.createdAt))
        .limit(5),
    ]);

  const questionFreq = new Map<string, { question: string; count: number }>();
  for (const msg of userMsgRows) {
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
  for (const c of convRows) {
    if (c.visitorSessionId) uniqueSessions.add(String(c.visitorSessionId));
    const key = c.startedAt.toISOString().slice(0, 10);
    const b = dayBuckets.get(key);
    if (b) {
      b.conversations += 1;
      if (c.hasUnanswered) b.unanswered += 1;
      if (c.leadCaptured) b.leads += 1;
    }
    const lang = c.language || "en";
    languageBreakdown[lang] = (languageBreakdown[lang] || 0) + 1;
  }

  let promptTokens = 0;
  let candidatesTokens = 0;
  let latencySum = 0;
  let latencyCount = 0;
  let thumbsUp = 0;
  let thumbsDown = 0;

  for (const row of assistantMsgRows) {
    if (typeof row.latencyMs === "number" && row.latencyMs > 0) {
      latencySum += row.latencyMs;
      latencyCount += 1;
    }
    if (row.feedback === "up") thumbsUp += 1;
    if (row.feedback === "down") thumbsDown += 1;
    const usage = (row.tokenUsage || {}) as Record<string, unknown>;
    promptTokens += Number(usage.promptTokens || 0);
    candidatesTokens += Number(usage.candidatesTokens || 0);
  }

  const totalFeedback = thumbsUp + thumbsDown;
  const csatPct = totalFeedback > 0 ? Math.round((thumbsUp / totalFeedback) * 100) : null;
  const totalConversations = convRows.length;
  const totalLeads = leadRows.length;
  const leadConversionPct =
    totalConversations > 0 ? Number(((totalLeads / totalConversations) * 100).toFixed(1)) : 0;

  return NextResponse.json({
    rangeDays,
    totalQuestions: userMsgRows.length,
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
    unansweredQuestions: unansweredRows.map((q) => ({
      ...q,
      created_at: q.created_at.toISOString(),
    })),
    trend30d: Array.from(dayBuckets.values()),
    languageBreakdown: Object.entries(languageBreakdown).map(([language, count]) => ({
      language: language === "hi" ? "Hindi" : "English",
      count,
    })),
    insights: insightRows.map(mapAiInsight),
  });
}
