import { generateEmbedding, generateGroundedAnswer, type RetrievedChunk } from "@/lib/ai/gemini";
import { canSendAiMessage } from "@/lib/billing/plans";
import { getCurrentPeriodYm } from "@/lib/utils";
import type { Chatbot, PlanTier, SourceReference } from "@/lib/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface RagTurnResult {
  conversationId: string;
  answer: string;
  isUnanswered: boolean;
  sources: SourceReference[];
  confidence: number;
  latencyMs: number;
}

export class QuotaExceededError extends Error {
  code = "QUOTA_EXCEEDED";
  constructor(message = "Monthly AI message quota exceeded for this plan.") {
    super(message);
    this.name = "QuotaExceededError";
  }
}

export async function getMonthlyMessageUsage(
  supabaseAdmin: SupabaseClient,
  userId: string,
  periodYm: string = getCurrentPeriodYm()
): Promise<number> {
  const { data } = await supabaseAdmin
    .from("usage_logs")
    .select("quantity")
    .eq("user_id", userId)
    .eq("event_type", "ai_message")
    .eq("period_ym", periodYm);

  if (!data) return 0;
  return data.reduce((sum, row) => sum + Number(row.quantity || 0), 0);
}

export async function retrieveRelevantChunks(
  supabaseAdmin: SupabaseClient,
  websiteId: string,
  query: string,
  matchCount = 6
): Promise<RetrievedChunk[]> {
  const queryEmbedding = await generateEmbedding(query);

  const { data, error } = await supabaseAdmin.rpc("match_knowledge_chunks", {
    query_embedding: queryEmbedding,
    target_website_id: websiteId,
    match_threshold: 0.3,
    match_count: matchCount,
  });

  if (error) {
    throw new Error(`Knowledge search failed: ${error.message}`);
  }

  return (data || []) as RetrievedChunk[];
}

export async function executeChatbotTurn(params: {
  supabaseAdmin: SupabaseClient;
  chatbot: Chatbot;
  sessionId: string;
  userMessage: string;
  source?: "widget" | "preview";
}): Promise<RagTurnResult> {
  const { supabaseAdmin, chatbot, sessionId, userMessage } = params;
  const periodYm = getCurrentPeriodYm();

  // 1. Enforce backend subscription quota
  const { data: subscription } = await supabaseAdmin
    .from("subscriptions")
    .select("plan, status")
    .eq("user_id", chatbot.owner_id)
    .single();

  const plan = (subscription?.plan || "free") as PlanTier;
  const usedThisMonth = await getMonthlyMessageUsage(supabaseAdmin, chatbot.owner_id, periodYm);
  if (!canSendAiMessage(plan, usedThisMonth)) {
    throw new QuotaExceededError(
      "This assistant has reached its monthly AI message quota. Please upgrade the plan to continue."
    );
  }

  // 2. Find or create conversation for this visitor session
  let { data: conversation } = await supabaseAdmin
    .from("conversations")
    .select("*")
    .eq("chatbot_id", chatbot.id)
    .eq("visitor_session_id", sessionId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nowIso = new Date().toISOString();
  if (!conversation) {
    const { data: created, error: convErr } = await supabaseAdmin
      .from("conversations")
      .insert({
        owner_id: chatbot.owner_id,
        website_id: chatbot.website_id,
        chatbot_id: chatbot.id,
        visitor_session_id: sessionId,
        title: userMessage.slice(0, 80),
        language: /[\u0900-\u097F]/.test(userMessage) ? "hi" : "en",
        message_count: 0,
        has_unanswered: false,
        started_at: nowIso,
        last_message_at: nowIso,
        metadata: { source: params.source || "widget" },
      })
      .select("*")
      .single();

    if (convErr || !created) {
      throw new Error("Could not create conversation session.");
    }
    conversation = created;
  }

  // 3. Load recent history for follow-up context
  const { data: historyRows } = await supabaseAdmin
    .from("messages")
    .select("role, content")
    .eq("conversation_id", conversation.id)
    .order("created_at", { ascending: false })
    .limit(8);

  const history = ((historyRows || []) as Array<{ role: string; content: string }>)
    .reverse()
    .filter((m): m is { role: "user" | "assistant"; content: string } =>
      m.role === "user" || m.role === "assistant"
    );

  // 4. Semantic search over the connected website's knowledge chunks
  const retrievalQuery =
    history.length > 0
      ? `${history.slice(-2).map((m) => m.content).join(" ")} ${userMessage}`
      : userMessage;

  const chunks = await retrieveRelevantChunks(supabaseAdmin, chatbot.website_id, retrievalQuery, 6);

  // 5. Generate grounded Gemini response
  const generated = await generateGroundedAnswer({
    businessName: chatbot.business_name,
    tone: chatbot.tone,
    language: chatbot.language,
    humanSupportContact: chatbot.human_support_contact,
    chunks,
    history,
    question: userMessage,
  });

  // 6. Store user + assistant messages
  const { error: msgErr } = await supabaseAdmin.from("messages").insert([
    {
      owner_id: chatbot.owner_id,
      conversation_id: conversation.id,
      role: "user",
      content: userMessage,
      sources: [],
      is_unanswered: generated.isUnanswered,
    },
    {
      owner_id: chatbot.owner_id,
      conversation_id: conversation.id,
      role: "assistant",
      content: generated.answer,
      sources: generated.sources,
      is_unanswered: generated.isUnanswered,
      confidence: generated.confidence,
      latency_ms: generated.latencyMs,
      token_usage: generated.tokenUsage,
    },
  ]);

  if (msgErr) {
    throw new Error("Failed to save conversation messages.");
  }

  // 7. Update conversation stats & usage logs
  await supabaseAdmin
    .from("conversations")
    .update({
      message_count: (conversation.message_count || 0) + 2,
      has_unanswered: Boolean(conversation.has_unanswered || generated.isUnanswered),
      last_message_at: new Date().toISOString(),
    })
    .eq("id", conversation.id);

  await supabaseAdmin.from("usage_logs").insert({
    user_id: chatbot.owner_id,
    website_id: chatbot.website_id,
    chatbot_id: chatbot.id,
    event_type: "ai_message",
    quantity: 1,
    period_ym: periodYm,
    metadata: {
      is_unanswered: generated.isUnanswered,
      source: params.source || "widget",
    },
  });

  return {
    conversationId: conversation.id,
    answer: generated.answer,
    isUnanswered: generated.isUnanswered,
    sources: generated.sources,
    confidence: generated.confidence,
    latencyMs: generated.latencyMs,
  };
}
