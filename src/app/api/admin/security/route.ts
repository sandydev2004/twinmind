import { NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { abuseReports, profiles, workflowExecutions } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { getIntegrationReadiness } from "@/lib/env";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { db } = auth.ctx;
  const [adminUsers, suspendedUsers, openReports, failedWorkflows] = await Promise.all([
    db
      .select({
        id: profiles.id,
        email: profiles.email,
        fullName: profiles.fullName,
        role: profiles.role,
        updatedAt: profiles.updatedAt,
      })
      .from(profiles)
      .where(inArray(profiles.role, ["admin", "super_admin"])),
    db
      .select({ id: profiles.id, email: profiles.email, fullName: profiles.fullName, updatedAt: profiles.updatedAt })
      .from(profiles)
      .where(eq(profiles.isSuspended, true)),
    db
      .select()
      .from(abuseReports)
      .where(eq(abuseReports.status, "open"))
      .orderBy(desc(abuseReports.createdAt))
      .limit(50),
    db
      .select()
      .from(workflowExecutions)
      .where(eq(workflowExecutions.status, "failed"))
      .orderBy(desc(workflowExecutions.startedAt))
      .limit(20),
  ]);

  const superAdminCount = adminUsers.filter((a) => a.role === "super_admin").length;

  return NextResponse.json({
    posture: {
      ...getIntegrationReadiness(),
      authCookieSecretStrong: Boolean(
        process.env.NEON_AUTH_COOKIE_SECRET && process.env.NEON_AUTH_COOKIE_SECRET.length >= 32
      ),
      rateLimitSaltSet: Boolean(process.env.RATE_LIMIT_SALT && process.env.RATE_LIMIT_SALT.length >= 16),
      stripeWebhookSecretSet: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      razorpayWebhookSecretSet: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
    },
    counts: {
      superAdmins: superAdminCount,
      admins: adminUsers.length,
      suspendedUsers: suspendedUsers.length,
      openAbuseReports: openReports.length,
      recentFailedWorkflows: failedWorkflows.length,
    },
    admins: adminUsers.map((a) => ({
      id: a.id,
      email: a.email,
      full_name: a.fullName || "",
      role: a.role,
      updated_at: a.updatedAt.toISOString(),
    })),
    suspended: suspendedUsers.map((s) => ({
      id: s.id,
      email: s.email,
      full_name: s.fullName || "",
      updated_at: s.updatedAt.toISOString(),
    })),
    openReports: openReports.map((r) => ({
      id: r.id,
      reason: r.reason,
      target_url: r.targetUrl,
      created_at: r.createdAt.toISOString(),
    })),
  });
}
