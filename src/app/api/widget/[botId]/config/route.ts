import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { chatbots, getDb } from "@/db";
import { isNeonDatabaseConfigured } from "@/lib/env";

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "public, max-age=60",
  };
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(request.headers.get("origin")),
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ botId: string }> }
) {
  const origin = request.headers.get("origin");
  if (!isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Widget service is not configured." },
      { status: 503, headers: corsHeaders(origin) }
    );
  }

  const { botId } = await context.params;
  const db = getDb();
  const [bot] = await db
    .select()
    .from(chatbots)
    .where(eq(chatbots.publicBotId, botId))
    .limit(1);

  if (!bot) {
    return NextResponse.json(
      { error: "Chatbot not found." },
      { status: 404, headers: corsHeaders(origin) }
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
      { error: "Origin is not authorized for this chatbot." },
      { status: 403, headers: corsHeaders(origin) }
    );
  }

  return NextResponse.json(
    {
      bot_id: bot.publicBotId,
      name: bot.name,
      business_name: bot.businessName,
      welcome_message: bot.welcomeMessage,
      primary_color: bot.primaryColor,
      icon: bot.icon,
      position: bot.position,
      language: bot.language,
      suggested_questions: bot.suggestedQuestions || [],
      human_support_contact: bot.humanSupportContact,
      lead_capture_enabled: bot.leadCaptureEnabled,
      consent_text: bot.consentText,
      active: bot.isActive,
    },
    { status: 200, headers: corsHeaders(origin) }
  );
}
