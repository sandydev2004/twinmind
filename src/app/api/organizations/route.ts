import { NextResponse } from "next/server";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { auditLogs, organizationMembers, organizations } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { createOrganizationSchema, inviteMemberSchema } from "@/lib/validation/schemas";
import { mapOrganization, mapOrgMember } from "@/lib/db/mappers";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { db, userId } = auth.ctx;

  // Find orgs owned by user OR where user is an active member
  const myMemberships = await db
    .select({ organizationId: organizationMembers.organizationId })
    .from(organizationMembers)
    .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, "active")));

  const memberOrgIds = myMemberships.map((m) => m.organizationId);

  const orgRows = await db
    .select()
    .from(organizations)
    .where(
      memberOrgIds.length > 0
        ? or(eq(organizations.ownerId, userId), inArray(organizations.id, memberOrgIds))
        : eq(organizations.ownerId, userId)
    )
    .orderBy(desc(organizations.createdAt));

  const visibleOrgIds = orgRows.map((o) => o.id);
  const memberRows =
    visibleOrgIds.length > 0
      ? await db
          .select()
          .from(organizationMembers)
          .where(inArray(organizationMembers.organizationId, visibleOrgIds))
          .orderBy(desc(organizationMembers.createdAt))
      : [];

  return NextResponse.json({
    organizations: orgRows.map(mapOrganization),
    members: memberRows.map(mapOrgMember),
    currentUserId: userId,
  });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { db, userId, email } = auth.ctx;
  const body = await request.json().catch(() => null);

  if (body && typeof body === "object" && "organization_id" in body) {
    const parsed = inviteMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid invite request." },
        { status: 400 }
      );
    }

    // Strict server-side authorization: only org owner or admin can invite
    const [org] = await db
      .select({ ownerId: organizations.ownerId })
      .from(organizations)
      .where(eq(organizations.id, parsed.data.organization_id))
      .limit(1);

    const [membership] = await db
      .select({ role: organizationMembers.role, status: organizationMembers.status })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, parsed.data.organization_id),
          eq(organizationMembers.userId, userId)
        )
      )
      .limit(1);

    const isAllowed =
      org?.ownerId === userId ||
      (membership?.status === "active" &&
        (membership.role === "owner" || membership.role === "admin"));

    if (!isAllowed) {
      return NextResponse.json(
        { error: "Only organization owners or admins can invite members." },
        { status: 403 }
      );
    }

    const [member] = await db
      .insert(organizationMembers)
      .values({
        organizationId: parsed.data.organization_id,
        invitedEmail: parsed.data.email.toLowerCase(),
        role: parsed.data.role,
        status: "invited",
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: userId,
      organizationId: parsed.data.organization_id,
      action: "member_invited",
      resourceType: "organization_members",
      resourceId: member.id,
      metadata: { email: parsed.data.email.toLowerCase(), role: parsed.data.role },
    });

    return NextResponse.json({ member: mapOrgMember(member) }, { status: 201 });
  }

  const parsed = createOrganizationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid organization name." },
      { status: 400 }
    );
  }

  const slugBase = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const slug = `${slugBase || "org"}-${Math.random().toString(36).slice(2, 7)}`;

  const [org] = await db
    .insert(organizations)
    .values({
      name: parsed.data.name,
      slug,
      ownerId: userId,
    })
    .returning();

  await db.insert(organizationMembers).values({
    organizationId: org.id,
    userId,
    invitedEmail: email,
    role: "owner",
    status: "active",
  });

  return NextResponse.json({ organization: mapOrganization(org) }, { status: 201 });
}
