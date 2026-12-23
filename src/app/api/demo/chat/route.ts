import { NextResponse } from "next/server";
import { z } from "zod";
import { isGeminiConfigured } from "@/lib/env";
import { generateGroundedAnswer, type RetrievedChunk } from "@/lib/ai/gemini";
import { checkRateLimit, getClientIp, hashIdentifier } from "@/lib/security/rate-limit";

const demoSchema = z.object({
  message: z.string().trim().min(1).max(600),
});

// Grounded TwinMind AI documentation chunks used strictly for the landing-page demo bot
const TWINMIND_PRODUCT_CHUNKS: RetrievedChunk[] = [
  {
    id: "tm-overview",
    source_title: "TwinMind AI Platform Overview",
    source_url: "https://twinmind.ai/#how-it-works",
    similarity: 0.94,
    content:
      "TwinMind AI lets businesses transform their authorized website content into an intelligent AI digital twin. After verifying domain ownership via DNS TXT, HTML meta tag, or well-known file, TwinMind respects robots.txt, crawls public pages, chunks text, creates pgvector embeddings, and powers a grounded Gemini RAG chatbot embeddable via a single script tag.",
  },
  {
    id: "tm-pricing",
    source_title: "TwinMind AI Pricing Plans",
    source_url: "https://twinmind.ai/#pricing",
    similarity: 0.92,
    content:
      "Plans: Free ($0/month) includes 1 verified website, 100 AI messages/month, basic chatbot, and limited analytics. Pro ($29/month or ₹2,499/month) includes 5 websites, 5,000 AI messages/month, advanced analytics, custom chatbot branding, and automatic rescans. Business ($99/month or ₹7,999/month) includes 20 websites, 20,000 AI messages/month, multiple chatbots, advanced integrations, and priority support.",
  },
  {
    id: "tm-security",
    source_title: "TwinMind AI Security & Privacy",
    source_url: "https://twinmind.ai/#features",
    similarity: 0.9,
    content:
      "Security features include Neon PostgreSQL with strict user- and organization-level data isolation, Neon Managed Better Auth, SSRF protection blocking localhost, private IP ranges, and cloud metadata endpoints, redirect DNS validation, rate limiting, domain ownership verification before full crawling, CSV formula injection protection, and consent-first lead collection. API keys are never exposed in frontend code.",
  },
  {
    id: "tm-languages",
    source_title: "TwinMind AI Languages & Lead Capture",
    source_url: "https://twinmind.ai/#features",
    similarity: 0.88,
    content:
      "TwinMind AI chatbots support both English and Hindi (auto-detect or pinned language), maintain multi-turn conversation context, cite source pages, honestly state when information is unavailable, and can collect consented leads (name, email, optional phone, enquiry) right inside the widget.",
  },
];

export async function POST(request: Request) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "Live AI demo requires GEMINI_API_KEY to be configured on the server. TwinMind AI never simulates fake AI responses.",
        code: "GEMINI_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const ipHash = hashIdentifier(getClientIp(request));
  const rate = checkRateLimit(`demo:${ipHash}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Demo rate limit reached. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = demoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid question." }, { status: 400 });
  }

  try {
    const result = await generateGroundedAnswer({
      businessName: "TwinMind AI",
      tone: "friendly",
      language: "auto",
      humanSupportContact: "Sign up to connect your own website",
      chunks: TWINMIND_PRODUCT_CHUNKS,
      history: [],
      question: parsed.data.message,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to reach Gemini API." },
      { status: 502 }
    );
  }
}
