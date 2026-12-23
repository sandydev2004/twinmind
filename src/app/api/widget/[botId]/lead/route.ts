import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { chatbots, conversations, getDb, leads, notifications } from "@/db";
import { isNeonDatabaseConfigured } from "@/lib/env";
import { widgetLeadSchema } from "@/lib/validation/schemas";
import { checkRateLimit, getClientIp, hashIdentifier } from "@/lib/security/rate-limit";
import { scoreLead } from "@/lib/leads/scoring";

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(request.headers.get("origin")),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ botId: string }> }
) {
  const origin = request.headers.get("origin");
  const headers = corsHeaders(origin);

  if (!isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Lead service is not configured." },
      { status: 503, headers }
    );
  }

  const { botId } = await context.params;
  const ipHash = hashIdentifier(getClientIp(request));
  const rate = checkRateLimit(`widget_lead:${botId}:${ipHash}`, 5, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many submissions. Please wait a minute." },
      { status: 429, headers }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = widgetLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Please complete all required fields and consent." },
      { status: 400, headers }
    );
  }

  const db = getDb();
  const [bot] = await db
    .select()
    .from(chatbots)
    .where(eq(chatbots.publicBotId, botId))
    .limit(1);

  if (!bot || !bot.isActive || !bot.leadCaptureEnabled) {
    return NextResponse.json(
      { error: "Lead capture is not enabled for this chatbot." },
      { status: 404, headers }
    );
  }

  const [conv] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        eq(conversations.chatbotId, bot.id),
        eq(conversations.visitorSessionId, parsed.data.sessionId)
      )
    )
    .orderBy(desc(conversations.createdAt))
    .limit(1);

  const leadScore = scoreLead({
    name: parsed.data.name,
    email: parsed.data.email,
    phone: parsed.data.phone || null,
    enquiry: parsed.data.enquiry,
  });

  await db.insert(leads).values({
    ownerId: bot.ownerId,
    websiteId: bot.websiteId,
    chatbotId: bot.id,
    conversationId: conv?.id ?? null,
    name: parsed.data.name,
    email: parsed.data.email,
    phone: parsed.data.phone || null,
    enquiry: parsed.data.enquiry,
    consentGiven: true,
    consentAt: new Date(),
    status: "new",
    score: leadScore.score,
    intentLevel: leadScore.intentLevel,
    history: [
      {
        at: new Date().toISOString(),
        event: `Captured via chatbot (${leadScore.intentLevel} intent, score ${leadScore.score})`,
      },
    ],
  });

  await db.insert(notifications).values({
    ownerId: bot.ownerId,
    type: "lead",
    title: `New ${leadScore.intentLevel.toUpperCase()} Intent Lead: ${parsed.data.name}`,
    body: `${parsed.data.email} — ${parsed.data.enquiry.slice(0, 140)}`,
    linkUrl: "/dashboard/leads",
  });

  if (conv?.id) {
    await db
      .update(conversations)
      .set({ leadCaptured: true })
      .where(eq(conversations.id, conv.id));
  }

  return NextResponse.json({ success: true }, { status: 201, headers });
}
