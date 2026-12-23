import { NextResponse } from "next/server";
import { and, desc, eq, gte } from "drizzle-orm";
import { aiInsights, messages, usageLogs } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { isGeminiConfigured } from "@/lib/env";
import { AiConfigurationError, generateBusinessInsightsFromMessages } from "@/lib/ai/gemini";
import { mapAiInsight } from "@/lib/db/mappers";
import { getCurrentPeriodYm } from "@/lib/utils";

export async function POST() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error: "GEMINI_API_KEY is not configured. Add it to generate AI business insights.",
        code: "GEMINI_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const userMsgRows = await auth.ctx.db
    .select({
      content: messages.content,
      isUnanswered: messages.isUnanswered,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(
      and(
        eq(messages.ownerId, auth.ctx.userId),
        eq(messages.role, "user"),
        gte(messages.createdAt, thirtyDaysAgo)
      )
    )
    .orderBy(desc(messages.createdAt))
    .limit(150);

  if (userMsgRows.length === 0) {
    return NextResponse.json(
      {
        error:
          "No recorded visitor conversations found yet. Embed your chatbot and collect real conversations first.",
      },
      { status: 400 }
    );
  }

  try {
    const summary = await generateBusinessInsightsFromMessages(
      userMsgRows.map((m) => ({
        content: m.content,
        isUnanswered: Boolean(m.isUnanswered),
        createdAt: m.createdAt.toISOString(),
      })),
      auth.ctx.profile.business_name || auth.ctx.profile.full_name || "Your Business"
    );

    const [saved] = await auth.ctx.db
      .insert(aiInsights)
      .values({
        ownerId: auth.ctx.userId,
        periodStart: thirtyDaysAgo,
        periodEnd: new Date(),
        conversationCount: userMsgRows.length,
        summary: summary as unknown as Record<string, unknown>,
      })
      .returning();

    await auth.ctx.db.insert(usageLogs).values({
      userId: auth.ctx.userId,
      eventType: "insight_report",
      quantity: 1,
      periodYm: getCurrentPeriodYm(),
    });

    return NextResponse.json({ insight: mapAiInsight(saved) }, { status: 201 });
  } catch (err) {
    if (err instanceof AiConfigurationError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate AI insights." },
      { status: 500 }
    );
  }
}
