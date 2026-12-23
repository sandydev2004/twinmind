import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/auth-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { getIntegrationReadiness, isSupabaseAdminConfigured } from "@/lib/env";
import { getCurrentPeriodYm } from "@/lib/utils";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is required for admin analytics." },
      { status: 503 }
    );
  }

  const admin = createAdminClient();
  const periodYm = getCurrentPeriodYm();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const [
    usersRes,
    activeUsersRes,
    websitesRes,
    conversationsRes,
    subsRes,
    usageRes,
    openAbuseRes,
    recentLogsRes,
  ] = await Promise.all([
    admin.from("profiles").select("*", { count: "exact", head: true }),
    admin
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .gte("updated_at", sevenDaysAgo.toISOString()),
    admin.from("websites").select("*", { count: "exact", head: true }),
    admin.from("conversations").select("*", { count: "exact", head: true }),
    admin.from("subscriptions").select("plan, status"),
    admin
      .from("usage_logs")
      .select("event_type, quantity")
      .eq("period_ym", periodYm),
    admin
      .from("abuse_reports")
      .select("*", { count: "exact", head: true })
      .eq("status", "open"),
    admin
      .from("admin_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const planCounts = { free: 0, pro: 0, business: 0 };
  for (const s of subsRes.data || []) {
    if (s.plan === "pro") planCounts.pro += 1;
    else if (s.plan === "business") planCounts.business += 1;
    else planCounts.free += 1;
  }

  const usageByType: Record<string, number> = {
    ai_message: 0,
    scan_page: 0,
    embedding: 0,
    insight_report: 0,
  };
  for (const u of usageRes.data || []) {
    usageByType[u.event_type] = (usageByType[u.event_type] || 0) + Number(u.quantity || 0);
  }

  return NextResponse.json({
    metrics: {
      totalUsers: usersRes.count ?? 0,
      activeUsers7d: activeUsersRes.count ?? 0,
      totalWebsites: websitesRes.count ?? 0,
      totalConversations: conversationsRes.count ?? 0,
      openAbuseReports: openAbuseRes.count ?? 0,
    },
    subscriptions: planCounts,
    usageThisMonth: usageByType,
    periodYm,
    health: {
      status: "operational",
      integrations: getIntegrationReadiness(),
    },
    recentLogs: recentLogsRes.data || [],
  });
}
