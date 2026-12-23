import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { knowledgeChunks, messages } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { getGeminiModels, isGeminiConfigured } from "@/lib/env";
import { estimateGeminiCostUsd } from "@/lib/ai/provider";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { db } = auth.ctx;
  const models = getGeminiModels();

  const [assistantRows, chunkRows] = await Promise.all([
    db
      .select({
        latencyMs: messages.latencyMs,
        isUnanswered: messages.isUnanswered,
        feedback: messages.feedback,
        tokenUsage: messages.tokenUsage,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(eq(messages.role, "assistant"))
      .limit(2000),
    db
      .select({ metadata: knowledgeChunks.metadata })
      .from(knowledgeChunks)
      .limit(5000),
  ]);

  let latencySum = 0;
  let latencyCount = 0;
  let maxLatencyMs = 0;
  let unanswered = 0;
  let promptTokens = 0;
  let candidatesTokens = 0;
  let thumbsUp = 0;
  let thumbsDown = 0;
  const modelCounts: Record<string, number> = {};

  for (const r of assistantRows) {
    if (typeof r.latencyMs === "number" && r.latencyMs > 0) {
      latencySum += r.latencyMs;
      latencyCount += 1;
      if (r.latencyMs > maxLatencyMs) maxLatencyMs = r.latencyMs;
    }
    if (r.isUnanswered) unanswered += 1;
    if (r.feedback === "up") thumbsUp += 1;
    if (r.feedback === "down") thumbsDown += 1;
    const u = (r.tokenUsage || {}) as Record<string, unknown>;
    promptTokens += Number(u.promptTokens || 0);
    candidatesTokens += Number(u.candidatesTokens || 0);
    const modelName = String(u.model || models.chatModel);
    modelCounts[modelName] = (modelCounts[modelName] || 0) + 1;
  }

  let embeddedChunks = 0;
  for (const c of chunkRows) {
    if ((c.metadata as Record<string, unknown>)?.embedded === true) {
      embeddedChunks += 1;
    }
  }

  return NextResponse.json({
    configured: isGeminiConfigured(),
    chatModel: models.chatModel,
    embeddingModel: models.embeddingModel,
    pricingRates: {
      inputCostPerMUsd: Number(process.env.GEMINI_INPUT_COST_PER_M || "0.30"),
      outputCostPerMUsd: Number(process.env.GEMINI_OUTPUT_COST_PER_M || "2.50"),
    },
    metrics: {
      totalResponses: assistantRows.length,
      avgLatencyMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0,
      maxLatencyMs,
      unansweredCount: unanswered,
      unansweredRatePct:
        assistantRows.length > 0 ? Number(((unanswered / assistantRows.length) * 100).toFixed(1)) : 0,
      thumbsUp,
      thumbsDown,
      promptTokens,
      candidatesTokens,
      estimatedCostUsd: estimateGeminiCostUsd(promptTokens, candidatesTokens),
      totalChunks: chunkRows.length,
      embeddedChunks,
    },
    modelBreakdown: Object.entries(modelCounts).map(([model, count]) => ({ model, count })),
  });
}
