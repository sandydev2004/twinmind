import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { chatbots, getDb } from "@/db";
import { isGeminiConfigured, isNeonDatabaseConfigured } from "@/lib/env";
import { widgetChatSchema } from "@/lib/validation/schemas";
import { checkRateLimit, getClientIp, hashIdentifier } from "@/lib/security/rate-limit";
import { executeChatbotTurn, QuotaExceededError } from "@/lib/rag/service";
import { AiConfigurationError } from "@/lib/ai/gemini";
import { mapChatbot } from "@/lib/db/mappers";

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
      { error: "Widget service is not configured." },
      { status: 503, headers }
    );
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error: "AI service is temporarily unavailable because GEMINI_API_KEY is not configured.",
        code: "GEMINI_NOT_CONFIGURED",
      },
      { status: 503, headers }
    );
  }

  const { botId } = await context.params;
  const ipHash = hashIdentifier(getClientIp(request));
  const rate = checkRateLimit(`widget_chat:${botId}:${ipHash}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many messages sent. Please wait a moment and try again." },
      { status: 429, headers }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = widgetChatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid chat request." },
      { status: 400, headers }
    );
  }

  const db = getDb();
  const [bot] = await db
    .select()
    .from(chatbots)
    .where(eq(chatbots.publicBotId, botId))
    .limit(1);

  if (!bot || !bot.isActive) {
    return NextResponse.json(
      { error: "This chatbot is unavailable." },
      { status: 404, headers }
    );
  }

  const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  if (
    origin &&
    origin !== appOrigin &&
    Array.isArray(bot.allowedOrigins) &&
    bot.allowedOrigins.length > 0 &&
    !bot.allowedOrigins.includes("*") &&
    !bot.allowedOrigins.some((o: string) => o.replace(/\/+$/, "") === origin.replace(/\/+$/, ""))
  ) {
    return NextResponse.json(
      { error: "This domain is not authorized to use this chatbot." },
      { status: 403, headers }
    );
  }

  try {
    const result = await executeChatbotTurn({
      chatbot: mapChatbot(bot),
      sessionId: parsed.data.sessionId,
      userMessage: parsed.data.message,
      source: "widget",
    });

    return NextResponse.json(result, { status: 200, headers });
  } catch (err) {
    if (err instanceof QuotaExceededError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 429, headers });
    }
    if (err instanceof AiConfigurationError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503, headers });
    }
    return NextResponse.json(
      { error: "Unable to generate a response right now. Please try again shortly." },
      { status: 500, headers }
    );
  }
}
