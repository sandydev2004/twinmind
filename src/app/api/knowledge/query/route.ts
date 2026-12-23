import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/security/auth-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { isGeminiConfigured, isSupabaseAdminConfigured } from "@/lib/env";
import { AiConfigurationError, generateGroundedAnswer } from "@/lib/ai/gemini";
import { retrieveRelevantChunks } from "@/lib/rag/service";

const querySchema = z.object({
  websiteId: z.string().uuid(),
  question: z.string().trim().min(2).max(1000),
});

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error: "Google Gemini API key is not configured on the server.",
        code: "GEMINI_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is required for vector search." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = querySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid query." },
      { status: 400 }
    );
  }

  const { data: website } = await auth.ctx.supabase
    .from("websites")
    .select("id, display_name, owner_id")
    .eq("id", parsed.data.websiteId)
    .eq("owner_id", auth.ctx.userId)
    .single();

  if (!website) {
    return NextResponse.json({ error: "Website not found." }, { status: 404 });
  }

  try {
    const admin = createAdminClient();
    const chunks = await retrieveRelevantChunks(admin, website.id, parsed.data.question, 6);
    const result = await generateGroundedAnswer({
      businessName: website.display_name,
      tone: "professional",
      language: "auto",
      chunks,
      history: [],
      question: parsed.data.question,
    });

    return NextResponse.json({
      ...result,
      retrievedCount: chunks.length,
    });
  } catch (err) {
    if (err instanceof AiConfigurationError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to run knowledge query." },
      { status: 500 }
    );
  }
}
