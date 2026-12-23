import crypto from "crypto";
import { getAppUrl, isRazorpayConfigured, isStripeConfigured } from "@/lib/env";
import type { PlanTier } from "@/lib/types/database";

export interface CheckoutSessionResult {
  provider: "stripe" | "razorpay";
  checkoutUrl?: string;
  subscriptionId?: string;
  keyId?: string;
  mode: "test" | "live";
}

/**
 * Verifies Stripe webhook signature (`t=...,v1=...`) using HMAC-SHA256.
 */
export function verifyStripeWebhookSignature(
  payload: string,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((kv) => {
      const [k, v] = kv.split("=");
      return [k?.trim(), v?.trim()];
    })
  );
  const timestamp = parts.t;
  const sig = parts.v1;
  if (!timestamp || !sig) return false;

  const signedPayload = `${timestamp}.${payload}`;
  const expected = crypto.createHmac("sha256", secret).update(signedPayload).digest("hex");

  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(sig, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies Razorpay webhook signature (`X-Razorpay-Signature`) using HMAC-SHA256.
 */
export function verifyRazorpayWebhookSignature(
  payload: string,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signatureHeader, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function createStripeCheckoutSession(params: {
  plan: Exclude<PlanTier, "free">;
  userId: string;
  userEmail: string;
}): Promise<CheckoutSessionResult> {
  if (!isStripeConfigured()) {
    throw new Error(
      "Stripe is not configured. Set STRIPE_SECRET_KEY, STRIPE_PRO_PRICE_ID, and STRIPE_BUSINESS_PRICE_ID."
    );
  }

  const secretKey = process.env.STRIPE_SECRET_KEY!;
  const priceId =
    params.plan === "pro"
      ? process.env.STRIPE_PRO_PRICE_ID!
      : process.env.STRIPE_BUSINESS_PRICE_ID!;
  const appUrl = getAppUrl();

  const body = new URLSearchParams({
    mode: "subscription",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    customer_email: params.userEmail,
    client_reference_id: params.userId,
    "metadata[user_id]": params.userId,
    "metadata[plan]": params.plan,
    "subscription_data[metadata][user_id]": params.userId,
    "subscription_data[metadata][plan]": params.plan,
    success_url: `${appUrl}/dashboard/billing?checkout=success`,
    cancel_url: `${appUrl}/dashboard/billing?checkout=canceled`,
  });

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const data = (await res.json()) as { url?: string; error?: { message?: string } };
  if (!res.ok || !data.url) {
    throw new Error(data.error?.message || "Failed to initialize Stripe checkout.");
  }

  return {
    provider: "stripe",
    checkoutUrl: data.url,
    mode: secretKey.startsWith("sk_live_") ? "live" : "test",
  };
}

export async function createRazorpaySubscription(params: {
  plan: Exclude<PlanTier, "free">;
  userId: string;
}): Promise<CheckoutSessionResult> {
  if (!isRazorpayConfigured()) {
    throw new Error(
      "Razorpay is not configured. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_PRO_PLAN_ID, and RAZORPAY_BUSINESS_PLAN_ID."
    );
  }

  const keyId = process.env.RAZORPAY_KEY_ID!;
  const keySecret = process.env.RAZORPAY_KEY_SECRET!;
  const planId =
    params.plan === "pro"
      ? process.env.RAZORPAY_PRO_PLAN_ID!
      : process.env.RAZORPAY_BUSINESS_PLAN_ID!;

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/subscriptions", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      plan_id: planId,
      total_count: 12,
      customer_notify: 1,
      notes: {
        user_id: params.userId,
        plan: params.plan,
      },
    }),
  });

  const data = (await res.json()) as {
    id?: string;
    short_url?: string;
    error?: { description?: string };
  };
  if (!res.ok || !data.id) {
    throw new Error(data.error?.description || "Failed to initialize Razorpay subscription.");
  }

  return {
    provider: "razorpay",
    subscriptionId: data.id,
    checkoutUrl: data.short_url,
    keyId,
    mode: keyId.startsWith("rzp_live_") ? "live" : "test",
  };
}
