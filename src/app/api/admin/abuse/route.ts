import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/auth-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { adminUpdateAbuseSchema } from "@/lib/validation/schemas";
import { isSupabaseAdminConfigured } from "@/lib/env";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Admin client not configured." }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("abuse_reports")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: "Failed to load abuse reports." }, { status: 500 });
  }

  return NextResponse.json({ reports: data || [] });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Admin client not configured." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const id = body?.id;
  const parsed = adminUpdateAbuseSchema.safeParse(body);
  if (!id || !parsed.success) {
    return NextResponse.json({ error: "Invalid abuse report update." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("abuse_reports")
    .update({
      status: parsed.data.status,
      resolved_by: ["resolved", "dismissed"].includes(parsed.data.status)
        ? auth.ctx.userId
        : null,
      resolved_at: ["resolved", "dismissed"].includes(parsed.data.status)
        ? new Date().toISOString()
        : null,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Abuse report not found." }, { status: 404 });
  }

  await admin.from("admin_logs").insert({
    actor_id: auth.ctx.userId,
    action: "abuse_report.updated",
    target_type: "abuse_report",
    target_id: id,
    severity: "info",
    details: parsed.data,
  });

  return NextResponse.json({ report: data });
}
