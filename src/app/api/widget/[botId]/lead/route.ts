import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/env";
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

  if (!isSupabaseAdminConfigured()) {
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

  const admin = createAdminClient();
  const { data: bot, error: botErr } = await admin
    .from("chatbots")
    .select("id, owner_id, website_id, lead_capture_enabled, is_active")
    .eq("public_bot_id", botId)
    .single();

  if (botErr || !bot || !bot.is_active || !bot.lead_capture_enabled) {
    return NextResponse.json(
      { error: "Lead capture is not enabled for this chatbot." },
      { status: 404, headers }
    );
  }

  // Link to active conversation if available
  const { data: conv } = await admin
    .from("conversations")
    .select("id")
    .eq("chatbot_id", bot.id)
    .eq("visitor_session_id", parsed.data.sessionId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const leadScore = scoreLead({
    name: parsed.data.name,
    email: parsed.data.email,
    phone: parsed.data.phone || null,
    enquiry: parsed.data.enquiry,
  });

  const { error: insertErr } = await admin.from("leads").insert({
    owner_id: bot.owner_id,
    website_id: bot.website_id,
    chatbot_id: bot.id,
    conversation_id: conv?.id ?? null,
    name: parsed.data.name,
    email: parsed.data.email,
    phone: parsed.data.phone || null,
    enquiry: parsed.data.enquiry,
    consent_given: true,
    consent_at: new Date().toISOString(),
    status: "new",
    score: leadScore.score,
    intent_level: leadScore.intentLevel,
    history: [
      {
        at: new Date().toISOString(),
        event: `Captured via chatbot (${leadScore.intentLevel} intent, score ${leadScore.score})`,
      },
    ],
  });

  if (insertErr) {
    return NextResponse.json(
      { error: "Could not save your enquiry. Please try again." },
      { status: 500, headers }
    );
  }

  await admin.from("notifications").insert({
    owner_id: bot.owner_id,
    type: "lead",
    title: `New ${leadScore.intentLevel.toUpperCase()} Intent Lead: ${parsed.data.name}`,
    body: `${parsed.data.email} — ${parsed.data.enquiry.slice(0, 140)}`,
    link_url: "/dashboard/leads",
  });

  if (conv?.id) {
    await admin
      .from("conversations")
      .update({ lead_captured: true })
      .eq("id", conv.id);
  }

  return NextResponse.json({ success: true }, { status: 201, headers });
}
