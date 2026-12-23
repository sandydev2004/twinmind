import { and, desc, eq } from "drizzle-orm";
import {
  getDb,
  conversations,
  messages,
  subscriptions,
  usageLogs,
} from "@/db";
import { generateEmbedding, generateGroundedAnswer, type RetrievedChunk } from "@/lib/ai/gemini";
import { matchWebsiteKnowledgeChunks } from "@/lib/db/vector";
import { canSendAiMessage } from "@/lib/billing/plans";
import { getCurrentPeriodYm } from "@/lib/utils";
import type { Chatbot, PlanTier, SourceReference } from "@/lib/types/database";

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
  userId: string,
  periodYm: string = getCurrentPeriodYm()
): Promise<number> {
  const db = getDb();
  const rows = await db
    .select({ quantity: usageLogs.quantity })
    .from(usageLogs)
    .where(
      and(
        eq(usageLogs.userId, userId),
        eq(usageLogs.eventType, "ai_message"),
        eq(usageLogs.periodYm, periodYm)
      )
    );

  return rows.reduce((sum, row) => sum + Number(row.quantity || 0), 0);
}

export async function retrieveRelevantChunks(
  websiteId: string,
  query: string,
  matchCount = 6
): Promise<RetrievedChunk[]> {
  const queryEmbedding = await generateEmbedding(query);
  return matchWebsiteKnowledgeChunks({
    queryEmbedding,
    websiteId,
    matchThreshold: 0.3,
    matchCount,
  });
}

export async function executeChatbotTurn(params: {
  chatbot: Chatbot;
  sessionId: string;
  userMessage: string;
  source?: "widget" | "preview";
}): Promise<RagTurnResult> {
  const { chatbot, sessionId, userMessage } = params;
  const db = getDb();
  const periodYm = getCurrentPeriodYm();

  // 1. Enforce backend subscription quota
  const [sub] = await db
    .select({ plan: subscriptions.plan, status: subscriptions.status })
    .from(subscriptions)
    .where(eq(subscriptions.userId, chatbot.owner_id))
    .limit(1);

  const plan = (sub?.plan || "free") as PlanTier;
  const usedThisMonth = await getMonthlyMessageUsage(chatbot.owner_id, periodYm);
  if (!canSendAiMessage(plan, usedThisMonth)) {
    throw new QuotaExceededError(
      "This assistant has reached its monthly AI message quota. Please upgrade the plan to continue."
    );
  }

  // 2. Find or create conversation for this visitor session
  let [conversation] = await db
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.chatbotId, chatbot.id),
        eq(conversations.visitorSessionId, sessionId)
      )
    )
    .orderBy(desc(conversations.createdAt))
    .limit(1);

  const now = new Date();
  if (!conversation) {
    const [created] = await db
      .insert(conversations)
      .values({
        ownerId: chatbot.owner_id,
        websiteId: chatbot.website_id,
        chatbotId: chatbot.id,
        visitorSessionId: sessionId,
        title: userMessage.slice(0, 80),
        language: /[\u0900-\u097F]/.test(userMessage) ? "hi" : "en",
        messageCount: 0,
        hasUnanswered: false,
        startedAt: now,
        lastMessageAt: now,
        metadata: { source: params.source || "widget" },
      })
      .returning();

    if (!created) {
      throw new Error("Could not create conversation session.");
    }
    conversation = created;
  }

  // 3. Load recent history for follow-up context
  const historyRows = await db
    .select({ role: messages.role, content: messages.content })
    .from(messages)
    .where(eq(messages.conversationId, conversation.id))
    .orderBy(desc(messages.createdAt))
    .limit(8);

  const history = historyRows
    .reverse()
    .filter((m): m is { role: "user" | "assistant"; content: string } =>
      m.role === "user" || m.role === "assistant"
    );

  // 4. Semantic pgvector search over the connected website's knowledge chunks
  const retrievalQuery =
    history.length > 0
      ? `${history.slice(-2).map((m) => m.content).join(" ")} ${userMessage}`
      : userMessage;

  const chunks = await retrieveRelevantChunks(chatbot.website_id, retrievalQuery, 6);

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
  await db.insert(messages).values([
    {
      ownerId: chatbot.owner_id,
      conversationId: conversation.id,
      role: "user",
      content: userMessage,
      sources: [],
      isUnanswered: generated.isUnanswered,
    },
    {
      ownerId: chatbot.owner_id,
      conversationId: conversation.id,
      role: "assistant",
      content: generated.answer,
      sources: generated.sources,
      isUnanswered: generated.isUnanswered,
      confidence: generated.confidence,
      latencyMs: generated.latencyMs,
      tokenUsage: generated.tokenUsage,
    },
  ]);

  // 7. Update conversation stats & usage logs
  await Promise.all([
    db
      .update(conversations)
      .set({
        messageCount: (conversation.messageCount || 0) + 2,
        hasUnanswered: Boolean(conversation.hasUnanswered || generated.isUnanswered),
        lastMessageAt: new Date(),
      })
      .where(eq(conversations.id, conversation.id)),
    db.insert(usageLogs).values({
      userId: chatbot.owner_id,
      websiteId: chatbot.website_id,
      chatbotId: chatbot.id,
      eventType: "ai_message",
      quantity: 1,
      periodYm,
      metadata: {
        is_unanswered: generated.isUnanswered,
        source: params.source || "widget",
      },
    }),
  ]);

  return {
    conversationId: conversation.id,
    answer: generated.answer,
    isUnanswered: generated.isUnanswered,
    sources: generated.sources,
    confidence: generated.confidence,
    latencyMs: generated.latencyMs,
  };
}
