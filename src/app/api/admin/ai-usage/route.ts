import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { messages, profiles, usageLogs, usageRecords } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { estimateGeminiCostUsd } from "@/lib/ai/provider";
import { getCurrentPeriodYm } from "@/lib/utils";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { db } = auth.ctx;
  const periodYm = getCurrentPeriodYm();

  const [usageLogRows, usageRecordRows, assistantMessages, userRows] = await Promise.all([
    db
      .select({
        userId: usageLogs.userId,
        eventType: usageLogs.eventType,
        quantity: usageLogs.quantity,
      })
      .from(usageLogs)
      .where(eq(usageLogs.periodYm, periodYm)),
    db
      .select()
      .from(usageRecords)
      .where(eq(usageRecords.periodYm, periodYm))
      .orderBy(desc(usageRecords.createdAt))
      .limit(200),
    db
      .select({
        ownerId: messages.ownerId,
        tokenUsage: messages.tokenUsage,
        latencyMs: messages.latencyMs,
      })
      .from(messages)
      .where(eq(messages.role, "assistant"))
      .limit(2000),
    db.select({ id: profiles.id, email: profiles.email, fullName: profiles.fullName }).from(profiles),
  ]);

  const userMap = new Map(userRows.map((u) => [u.id, u]));

  const byEventType: Record<string, number> = {};
  const byUserEvents = new Map<string, number>();
  for (const row of usageLogRows) {
    byEventType[row.eventType] = (byEventType[row.eventType] || 0) + Number(row.quantity || 0);
    byUserEvents.set(row.userId, (byUserEvents.get(row.userId) || 0) + Number(row.quantity || 0));
  }

  let promptTokens = 0;
  let candidatesTokens = 0;
  const byUserTokens = new Map<string, { prompt: number; candidates: number; messages: number }>();

  for (const m of assistantMessages) {
    const usage = (m.tokenUsage || {}) as Record<string, unknown>;
    const p = Number(usage.promptTokens || 0);
    const c = Number(usage.candidatesTokens || 0);
    promptTokens += p;
    candidatesTokens += c;
    const prev = byUserTokens.get(m.ownerId) || { prompt: 0, candidates: 0, messages: 0 };
    prev.prompt += p;
    prev.candidates += c;
    prev.messages += 1;
    byUserTokens.set(m.ownerId, prev);
  }

  const topUsers = Array.from(byUserTokens.entries())
    .map(([userId, stats]) => {
      const user = userMap.get(userId);
      return {
        user_id: userId,
        email: user?.email || userId,
        name: user?.fullName || "User",
        messages: stats.messages,
        total_tokens: stats.prompt + stats.candidates,
        events_this_month: byUserEvents.get(userId) || 0,
        estimated_cost_usd: estimateGeminiCostUsd(stats.prompt, stats.candidates),
      };
    })
    .sort((a, b) => b.total_tokens - a.total_tokens)
    .slice(0, 20);

  return NextResponse.json({
    periodYm,
    totals: {
      promptTokens,
      candidatesTokens,
      totalTokens: promptTokens + candidatesTokens,
      estimatedCostUsd: estimateGeminiCostUsd(promptTokens, candidatesTokens),
      assistantResponses: assistantMessages.length,
      usageRecordCount: usageRecordRows.length,
    },
    byEventType,
    topUsers,
  });
}
