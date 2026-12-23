import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { websites } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { isGeminiConfigured } from "@/lib/env";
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

  const body = await request.json().catch(() => null);
  const parsed = querySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid query." },
      { status: 400 }
    );
  }

  const [website] = await auth.ctx.db
    .select({ id: websites.id, displayName: websites.displayName })
    .from(websites)
    .where(and(eq(websites.id, parsed.data.websiteId), eq(websites.ownerId, auth.ctx.userId)))
    .limit(1);

  if (!website) {
    return NextResponse.json({ error: "Website not found." }, { status: 404 });
  }

  try {
    const chunks = await retrieveRelevantChunks(website.id, parsed.data.question, 6);
    const result = await generateGroundedAnswer({
      businessName: website.displayName,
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
