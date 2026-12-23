import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/auth-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/env";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Admin client not configured." }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("admin_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: "Failed to load system logs." }, { status: 500 });
  }

  return NextResponse.json({ logs: data || [] });
}
