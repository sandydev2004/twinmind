import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/security/auth-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/env";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Admin client not configured." }, { status: 503 });
  }

  const q = new URL(request.url).searchParams.get("q")?.trim() || "";
  const admin = createAdminClient();

  let query = admin
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (q) {
    const safeQ = q.replace(/[,()%]/g, " ").trim();
    if (safeQ) {
      query = query.or(`email.ilike.%${safeQ}%,full_name.ilike.%${safeQ}%,business_name.ilike.%${safeQ}%`);
    }
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Failed to load users." }, { status: 500 });
  }

  return NextResponse.json({ users: data || [] });
}
