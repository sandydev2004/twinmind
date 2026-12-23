import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { digitalTwins, organizationMembers, organizations, profiles, websites } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { db } = auth.ctx;

  const [orgRows, memberCounts, twinCounts, websiteCounts] = await Promise.all([
    db
      .select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        ownerId: organizations.ownerId,
        ownerEmail: profiles.email,
        ownerName: profiles.fullName,
        createdAt: organizations.createdAt,
      })
      .from(organizations)
      .leftJoin(profiles, eq(organizations.ownerId, profiles.id))
      .orderBy(desc(organizations.createdAt))
      .limit(200),
    db
      .select({
        organizationId: organizationMembers.organizationId,
        count: sql<number>`count(*)::int`,
      })
      .from(organizationMembers)
      .groupBy(organizationMembers.organizationId),
    db
      .select({
        organizationId: digitalTwins.organizationId,
        count: sql<number>`count(*)::int`,
      })
      .from(digitalTwins)
      .groupBy(digitalTwins.organizationId),
    db
      .select({
        organizationId: websites.organizationId,
        count: sql<number>`count(*)::int`,
      })
      .from(websites)
      .groupBy(websites.organizationId),
  ]);

  const membersByOrg = new Map(memberCounts.map((m) => [m.organizationId, m.count]));
  const twinsByOrg = new Map(twinCounts.map((t) => [t.organizationId, t.count]));
  const sitesByOrg = new Map(websiteCounts.map((w) => [w.organizationId, w.count]));

  return NextResponse.json({
    organizations: orgRows.map((o) => ({
      id: o.id,
      name: o.name,
      slug: o.slug,
      owner_id: o.ownerId,
      owner_email: o.ownerEmail || "",
      owner_name: o.ownerName || "",
      member_count: membersByOrg.get(o.id) ?? 0,
      twin_count: twinsByOrg.get(o.id) ?? 0,
      website_count: sitesByOrg.get(o.id) ?? 0,
      created_at: o.createdAt.toISOString(),
    })),
  });
}
