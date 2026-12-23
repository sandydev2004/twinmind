import { NextResponse } from "next/server";
import { desc, eq, gte, sql } from "drizzle-orm";
import {
  abuseReports,
  adminLogs,
  conversations,
  profiles,
  subscriptions,
  usageLogs,
  websites,
} from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { getIntegrationReadiness } from "@/lib/env";
import { mapAdminLog } from "@/lib/db/mappers";
import { getCurrentPeriodYm } from "@/lib/utils";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { db } = auth.ctx;
  const periodYm = getCurrentPeriodYm();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const [
    [usersCount],
    [activeUsersCount],
    [websitesCount],
    [conversationsCount],
    subsRows,
    usageRows,
    [openAbuseCount],
    recentLogRows,
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(profiles),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(profiles)
      .where(gte(profiles.updatedAt, sevenDaysAgo)),
    db.select({ count: sql<number>`count(*)::int` }).from(websites),
    db.select({ count: sql<number>`count(*)::int` }).from(conversations),
    db.select({ plan: subscriptions.plan, status: subscriptions.status }).from(subscriptions),
    db
      .select({ eventType: usageLogs.eventType, quantity: usageLogs.quantity })
      .from(usageLogs)
      .where(eq(usageLogs.periodYm, periodYm)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(abuseReports)
      .where(eq(abuseReports.status, "open")),
    db.select().from(adminLogs).orderBy(desc(adminLogs.createdAt)).limit(10),
  ]);

  const planCounts = { free: 0, starter: 0, pro: 0, business: 0, enterprise: 0 };
  for (const s of subsRows) {
    if (s.plan === "starter") planCounts.starter += 1;
    else if (s.plan === "pro") planCounts.pro += 1;
    else if (s.plan === "business") planCounts.business += 1;
    else if (s.plan === "enterprise") planCounts.enterprise += 1;
    else planCounts.free += 1;
  }

  const usageByType: Record<string, number> = {
    ai_message: 0,
    scan_page: 0,
    embedding: 0,
    insight_report: 0,
  };
  for (const u of usageRows) {
    usageByType[u.eventType] = (usageByType[u.eventType] || 0) + Number(u.quantity || 0);
  }

  return NextResponse.json({
    metrics: {
      totalUsers: usersCount?.count ?? 0,
      activeUsers7d: activeUsersCount?.count ?? 0,
      totalWebsites: websitesCount?.count ?? 0,
      totalConversations: conversationsCount?.count ?? 0,
      openAbuseReports: openAbuseCount?.count ?? 0,
    },
    subscriptions: planCounts,
    usageThisMonth: usageByType,
    periodYm,
    health: {
      status: "operational",
      integrations: getIntegrationReadiness(),
    },
    recentLogs: recentLogRows.map(mapAdminLog),
  });
}
