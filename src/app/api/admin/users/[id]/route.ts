import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/auth-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { adminUpdateUserSchema } from "@/lib/validation/schemas";
import { isSupabaseAdminConfigured } from "@/lib/env";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Admin client not configured." }, { status: 503 });
  }

  const { id } = await context.params;
  if (id === auth.ctx.userId) {
    return NextResponse.json(
      { error: "Admins cannot suspend or demote their own account." },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = adminUpdateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user update payload." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .update(parsed.data)
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  await admin.from("admin_logs").insert({
    actor_id: auth.ctx.userId,
    action: "user.updated",
    target_type: "profile",
    target_id: id,
    severity: parsed.data.is_suspended ? "warning" : "info",
    details: parsed.data,
  });

  return NextResponse.json({ user: data });
}
