import { describe, it, expect } from "vitest";
import crypto from "crypto";
import {
  signupSchema,
  loginSchema,
  resetPasswordSchema,
  onboardingSchema,
  widgetLeadSchema,
} from "@/lib/validation/schemas";
import { checkRoleAccess } from "@/lib/security/auth-guard";
import {
  canAddWebsite,
  canAddChatbot,
  canSendAiMessage,
  canUseAutoRescan,
  canUseCustomBranding,
} from "@/lib/billing/plans";
import {
  verifyStripeWebhookSignature,
  verifyRazorpayWebhookSignature,
} from "@/lib/billing/providers";
import {
  buildGroundedSystemPrompt,
  parseGroundedResponse,
  UNANSWERED_MARKER,
} from "@/lib/ai/gemini";
import { escapeCsvCell, toCsv, safeExternalHref } from "@/lib/utils";
import { checkRateLimit } from "@/lib/security/rate-limit";

describe("Authentication & Validation Schemas", () => {
  it("validates signup password strength and terms acceptance", () => {
    const weak = signupSchema.safeParse({
      fullName: "Alex",
      email: "alex@example.com",
      password: "weak",
      confirmPassword: "weak",
      acceptedTerms: true,
    });
    expect(weak.success).toBe(false);

    const noTerms = signupSchema.safeParse({
      fullName: "Alex",
      email: "alex@example.com",
      password: "Password123",
      confirmPassword: "Password123",
      acceptedTerms: false,
    });
    expect(noTerms.success).toBe(false);

    const mismatch = signupSchema.safeParse({
      fullName: "Alex",
      email: "alex@example.com",
      password: "Password123",
      confirmPassword: "Password456",
      acceptedTerms: true,
    });
    expect(mismatch.success).toBe(false);

    const valid = signupSchema.safeParse({
      fullName: "Alex Sharma",
      email: "alex@example.com",
      password: "Password123",
      confirmPassword: "Password123",
      acceptedTerms: true,
    });
    expect(valid.success).toBe(true);
  });

  it("validates login, password reset, onboarding, and consent-first lead schemas", () => {
    expect(loginSchema.safeParse({ email: "bad", password: "123" }).success).toBe(false);
    expect(
      resetPasswordSchema.safeParse({ password: "Password1", confirmPassword: "Password1" })
        .success
    ).toBe(true);
    expect(onboardingSchema.safeParse({}).success).toBe(true);

    // Lead MUST have explicit consentGiven: true
    expect(
      widgetLeadSchema.safeParse({
        sessionId: "tm_session_123456",
        name: "Riya",
        email: "riya@example.com",
        enquiry: "Interested in Pro plan pricing.",
        consentGiven: false,
      }).success
    ).toBe(false);

    expect(
      widgetLeadSchema.safeParse({
        sessionId: "tm_session_123456",
        name: "Riya",
        email: "riya@example.com",
        enquiry: "Interested in Pro plan pricing.",
        consentGiven: true,
      }).success
    ).toBe(true);
  });
});

describe("RBAC & Admin Permissions", () => {
  it("denies unauthenticated, suspended, and non-admin access to admin resources", () => {
    expect(checkRoleAccess(null, "user").status).toBe(401);
    expect(checkRoleAccess({ role: "user", is_suspended: true }, "user").status).toBe(403);
    expect(checkRoleAccess({ role: "user", is_suspended: false }, "admin").status).toBe(403);
    expect(checkRoleAccess({ role: "admin", is_suspended: true }, "admin").status).toBe(403);
    expect(checkRoleAccess({ role: "admin", is_suspended: false }, "admin").allowed).toBe(true);
  });
});

describe("Subscription Plan Limits", () => {
  it("enforces website, chatbot, message, auto-rescan, and branding quotas", () => {
    expect(canAddWebsite("free", 0)).toBe(true);
    expect(canAddWebsite("free", 1)).toBe(false);
    expect(canAddWebsite("pro", 4)).toBe(true);
    expect(canAddWebsite("pro", 5)).toBe(false);
    expect(canAddWebsite("business", 19)).toBe(true);
    expect(canAddWebsite("business", 20)).toBe(false);

    expect(canAddChatbot("free", 1)).toBe(false);
    expect(canAddChatbot("pro", 3)).toBe(true);

    expect(canSendAiMessage("free", 99)).toBe(true);
    expect(canSendAiMessage("free", 100)).toBe(false);
    expect(canSendAiMessage("pro", 4999)).toBe(true);
    expect(canSendAiMessage("pro", 5000)).toBe(false);

    expect(canUseAutoRescan("free")).toBe(false);
    expect(canUseAutoRescan("pro")).toBe(true);
    expect(canUseCustomBranding("free")).toBe(false);
    expect(canUseCustomBranding("business")).toBe(true);
  });
});

describe("Webhook Signature Verification", () => {
  it("verifies Stripe HMAC-SHA256 signatures and rejects tampering", () => {
    const secret = "whsec_test_secret";
    const payload = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
    const ts = "1700000000";
    const sig = crypto.createHmac("sha256", secret).update(`${ts}.${payload}`).digest("hex");

    expect(verifyStripeWebhookSignature(payload, `t=${ts},v1=${sig}`, secret)).toBe(true);
    expect(verifyStripeWebhookSignature(`${payload}x`, `t=${ts},v1=${sig}`, secret)).toBe(false);
  });

  it("verifies Razorpay HMAC-SHA256 signatures and rejects tampering", () => {
    const secret = "rzp_whsec_test";
    const payload = JSON.stringify({ event: "subscription.activated" });
    const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");

    expect(verifyRazorpayWebhookSignature(payload, sig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(payload, "deadbeef", secret)).toBe(false);
  });
});

describe("Grounded AI RAG Prompting", () => {
  const sampleChunks = [
    {
      id: "1",
      source_title: "Delivery Policy",
      source_url: "https://shop.example.com/delivery",
      similarity: 0.88,
      content: "Standard shipping takes 3-5 business days and is free above $50.",
    },
  ];

  it("instructs model to support Hindi & English and avoid hallucinating", () => {
    const prompt = buildGroundedSystemPrompt({
      businessName: "Acme Shop",
      tone: "friendly",
      language: "auto",
      humanSupportContact: "help@acme.example.com",
      chunks: sampleChunks,
      history: [],
      question: "What are shipping charges?",
    });
    expect(prompt).toContain("Acme Shop");
    expect(prompt).toContain("English and Hindi");
    expect(prompt).toContain(UNANSWERED_MARKER);
    expect(prompt).toContain("help@acme.example.com");
  });

  it("flags unanswered marker and omits source references when context is missing", () => {
    const unanswered = parseGroundedResponse(
      `${UNANSWERED_MARKER} Sorry, I do not have enough information.`,
      sampleChunks
    );
    expect(unanswered.isUnanswered).toBe(true);
    expect(unanswered.answer).not.toContain(UNANSWERED_MARKER);
    expect(unanswered.sources).toEqual([]);
    expect(unanswered.confidence).toBe(0);

    const grounded = parseGroundedResponse(
      "Standard shipping takes 3-5 business days.",
      sampleChunks
    );
    expect(grounded.isUnanswered).toBe(false);
    expect(grounded.sources).toHaveLength(1);
    expect(grounded.confidence).toBeGreaterThan(0.8);
  });
});

describe("Security Helpers (CSV, URLs, Rate Limit)", () => {
  it("escapes CSV formula injection payloads safely", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe(`"'=CMD|' /C calc'!A0"`);
    expect(escapeCsvCell("+SUM(A1:A2)")).toBe(`"'+SUM(A1:A2)"`);
    const csv = toCsv(["Name"], [["@evil"]]);
    expect(csv).toContain(`"'@evil"`);
  });

  it("blocks javascript: URLs in external links", () => {
    expect(safeExternalHref("javascript:alert(1)")).toBeNull();
    expect(safeExternalHref("https://twinmind.ai")).toBe("https://twinmind.ai/");
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test:${Date.now()}`;
    expect(checkRateLimit(key, 2, 1000, 100).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 1000, 200).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 1000, 300).allowed).toBe(false);
    expect(checkRateLimit(key, 2, 1000, 1200).allowed).toBe(true);
  });
});
