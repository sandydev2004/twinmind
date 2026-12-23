import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/env";

export async function POST() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is required to update subscriptions." },
      { status: 503 }
    );
  }

  const admin = createAdminClient();
  const { data: current } = await admin
    .from("subscriptions")
    .select("*")
    .eq("user_id", auth.ctx.userId)
    .single();

  if (!current || current.plan === "free") {
    return NextResponse.json(
      { error: "You are already on the Free plan." },
      { status: 400 }
    );
  }

  const isLocalNoProvider = current.provider === "none";
  const { data: updated, error } = await admin
    .from("subscriptions")
    .update(
      isLocalNoProvider
        ? { plan: "free", status: "active", cancel_at_period_end: false }
        : { cancel_at_period_end: true }
    )
    .eq("user_id", auth.ctx.userId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to update subscription status." }, { status: 500 });
  }

  return NextResponse.json({
    subscription: updated,
    message: isLocalNoProvider
      ? "Downgraded to Free plan."
      : "Cancellation scheduled for the end of your billing period.",
  });
}
