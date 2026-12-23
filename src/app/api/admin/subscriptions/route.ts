import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/auth-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { adminUpdateSubscriptionSchema } from "@/lib/validation/schemas";
import { isSupabaseAdminConfigured } from "@/lib/env";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Admin client not configured." }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("subscriptions")
    .select("*, profiles(email, full_name)")
    .order("updated_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: "Failed to load subscriptions." }, { status: 500 });
  }

  return NextResponse.json({ subscriptions: data || [] });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Admin client not configured." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const userId = body?.userId;
  const parsed = adminUpdateSubscriptionSchema.safeParse(body);
  if (!userId || !parsed.success) {
    return NextResponse.json({ error: "Invalid subscription update payload." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("subscriptions")
    .update({
      plan: parsed.data.plan,
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
    })
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Subscription not found." }, { status: 404 });
  }

  await admin.from("admin_logs").insert({
    actor_id: auth.ctx.userId,
    action: "subscription.updated",
    target_type: "subscription",
    target_id: userId,
    severity: "info",
    details: parsed.data,
  });

  return NextResponse.json({ subscription: data });
}
