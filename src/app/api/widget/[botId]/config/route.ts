import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/env";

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
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Widget service is not configured." },
      { status: 503, headers: corsHeaders(origin) }
    );
  }

  const { botId } = await context.params;
  const admin = createAdminClient();

  const { data: bot, error } = await admin
    .from("chatbots")
    .select(
      "public_bot_id, name, business_name, welcome_message, primary_color, icon, position, language, suggested_questions, human_support_contact, lead_capture_enabled, consent_text, allowed_origins, is_active"
    )
    .eq("public_bot_id", botId)
    .single();

  if (error || !bot) {
    return NextResponse.json(
      { error: "Chatbot not found." },
      { status: 404, headers: corsHeaders(origin) }
    );
  }

  // Enforce allowed origins if configured (always allow same-origin requests)
  const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  if (
    origin &&
    origin !== appOrigin &&
    Array.isArray(bot.allowed_origins) &&
    bot.allowed_origins.length > 0 &&
    !bot.allowed_origins.includes("*") &&
    !bot.allowed_origins.some((o: string) => o.replace(/\/+$/, "") === origin.replace(/\/+$/, ""))
  ) {
    return NextResponse.json(
      { error: "Origin is not authorized for this chatbot." },
      { status: 403, headers: corsHeaders(origin) }
    );
  }

  return NextResponse.json(
    {
      bot_id: bot.public_bot_id,
      name: bot.name,
      business_name: bot.business_name,
      welcome_message: bot.welcome_message,
      primary_color: bot.primary_color,
      icon: bot.icon,
      position: bot.position,
      language: bot.language,
      suggested_questions: bot.suggested_questions || [],
      human_support_contact: bot.human_support_contact,
      lead_capture_enabled: bot.lead_capture_enabled,
      consent_text: bot.consent_text,
      active: bot.is_active,
    },
    { status: 200, headers: corsHeaders(origin) }
  );
}
