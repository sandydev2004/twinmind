import type { LeadIntentLevel } from "@/lib/types/database";

const HIGH_INTENT_KEYWORDS = [
  "buy",
  "purchase",
  "pricing",
  "price",
  "quote",
  "demo",
  "trial",
  "enterprise",
  "contract",
  "subscribe",
  "upgrade",
  "book a call",
  "urgent",
  "asap",
  "timeline",
  "budget",
  "khareed",
  "daam",
  "keemat",
];

const MEDIUM_INTENT_KEYWORDS = [
  "interested",
  "details",
  "plans",
  "cost",
  "how much",
  "compare",
  "features",
  "integration",
  "consultation",
  "team",
  "company",
  "business",
];

export interface LeadScoreResult {
  score: number;
  intentLevel: LeadIntentLevel;
  signals: string[];
}

export function scoreLead(input: {
  name?: string;
  email?: string;
  phone?: string | null;
  enquiry: string;
}): LeadScoreResult {
  let score = 20;
  const signals: string[] = [];
  const text = input.enquiry.toLowerCase();

  if (input.email && !/@(gmail|yahoo|hotmail|outlook)\./i.test(input.email)) {
    score += 18;
    signals.push("Business email domain");
  } else if (input.email) {
    score += 6;
  }

  if (input.phone && input.phone.trim().length >= 7) {
    score += 14;
    signals.push("Phone number provided");
  }

  if (input.enquiry.trim().length >= 60) {
    score += 8;
    signals.push("Detailed enquiry");
  }

  let highHits = 0;
  for (const kw of HIGH_INTENT_KEYWORDS) {
    if (text.includes(kw)) highHits += 1;
  }
  if (highHits > 0) {
    score += Math.min(35, highHits * 12);
    signals.push(`Purchase intent keywords (${highHits})`);
  }

  let medHits = 0;
  for (const kw of MEDIUM_INTENT_KEYWORDS) {
    if (text.includes(kw)) medHits += 1;
  }
  if (medHits > 0) {
    score += Math.min(18, medHits * 6);
    signals.push(`Evaluation keywords (${medHits})`);
  }

  const bounded = Math.max(0, Math.min(100, Math.round(score)));
  const intentLevel: LeadIntentLevel =
    bounded >= 65 ? "high" : bounded >= 40 ? "medium" : "low";

  return { score: bounded, intentLevel, signals };
}
