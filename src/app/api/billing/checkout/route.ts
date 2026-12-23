import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { billingCheckoutSchema } from "@/lib/validation/schemas";
import { createRazorpaySubscription, createStripeCheckoutSession } from "@/lib/billing/providers";
import { isRazorpayConfigured, isStripeConfigured } from "@/lib/env";

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = billingCheckoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid billing request." },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.provider === "stripe") {
      if (!isStripeConfigured()) {
        return NextResponse.json(
          {
            error:
              "Stripe is not configured on this server. Add STRIPE_SECRET_KEY, STRIPE_PRO_PRICE_ID, and STRIPE_BUSINESS_PRICE_ID.",
            code: "STRIPE_NOT_CONFIGURED",
          },
          { status: 503 }
        );
      }

      const session = await createStripeCheckoutSession({
        plan: parsed.data.plan,
        userId: auth.ctx.userId,
        userEmail: auth.ctx.email,
      });
      return NextResponse.json(session);
    }

    if (!isRazorpayConfigured()) {
      return NextResponse.json(
        {
          error:
            "Razorpay is not configured on this server. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_PRO_PLAN_ID, and RAZORPAY_BUSINESS_PLAN_ID.",
          code: "RAZORPAY_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    const session = await createRazorpaySubscription({
      plan: parsed.data.plan,
      userId: auth.ctx.userId,
    });
    return NextResponse.json(session);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Payment initialization failed." },
      { status: 502 }
    );
  }
}
