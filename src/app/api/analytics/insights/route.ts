import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { isGeminiConfigured, isSupabaseAdminConfigured } from "@/lib/env";
import { AiConfigurationError, generateBusinessInsightsFromMessages } from "@/lib/ai/gemini";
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

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is required to persist insight reports." },
      { status: 503 }
    );
  }

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const { data: userMessages, error } = await auth.ctx.supabase
    .from("messages")
    .select("content, is_unanswered, created_at")
    .eq("owner_id", auth.ctx.userId)
    .eq("role", "user")
    .gte("created_at", thirtyDaysAgo.toISOString())
    .order("created_at", { ascending: false })
    .limit(150);

  if (error) {
    return NextResponse.json({ error: "Failed to load conversation data." }, { status: 500 });
  }

  if (!userMessages || userMessages.length === 0) {
    return NextResponse.json(
      {
        error: "No recorded visitor conversations found yet. Embed your chatbot and collect real conversations first.",
      },
      { status: 400 }
    );
  }

  try {
    const summary = await generateBusinessInsightsFromMessages(
      userMessages.map((m) => ({
        content: m.content,
        isUnanswered: Boolean(m.is_unanswered),
        createdAt: m.created_at,
      })),
      auth.ctx.profile.business_name || auth.ctx.profile.full_name || "Your Business"
    );

    const admin = createAdminClient();
    const { data: saved, error: insertErr } = await admin
      .from("ai_insights")
      .insert({
        owner_id: auth.ctx.userId,
        period_start: thirtyDaysAgo.toISOString(),
        period_end: new Date().toISOString(),
        conversation_count: userMessages.length,
        summary,
      })
      .select("*")
      .single();

    if (insertErr) {
      throw new Error("Failed to save generated insights report.");
    }

    await admin.from("usage_logs").insert({
      user_id: auth.ctx.userId,
      event_type: "insight_report",
      quantity: 1,
      period_ym: getCurrentPeriodYm(),
    });

    return NextResponse.json({ insight: saved }, { status: 201 });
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
