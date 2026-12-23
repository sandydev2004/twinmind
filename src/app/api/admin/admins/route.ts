import { NextResponse } from "next/server";
import { and, desc, eq, ilike, inArray } from "drizzle-orm";
import { adminLogs, profiles } from "@/db";
import { isSuperAdminRole, requireAdmin, requireSuperAdmin } from "@/lib/security/auth-guard";
import { adminGrantRoleSchema, adminManageRoleSchema } from "@/lib/validation/schemas";
import { mapProfile } from "@/lib/db/mappers";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select()
    .from(profiles)
    .where(inArray(profiles.role, ["super_admin", "admin"]))
    .orderBy(desc(profiles.updatedAt));

  const mapped = rows.map(mapProfile);
  const superAdminCount = mapped.filter(
    (p) => p.role === "super_admin" && !p.is_suspended
  ).length;

  return NextResponse.json({
    admins: mapped,
    callerId: auth.ctx.userId,
    callerRole: auth.ctx.profile.role,
    superAdminCount,
  });
}

export async function POST(request: Request) {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = adminGrantRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid email or role." },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const [target] = await auth.ctx.db
    .select()
    .from(profiles)
    .where(ilike(profiles.email, normalizedEmail))
    .limit(1);

  if (!target) {
    return NextResponse.json(
      {
        error:
          "No registered account found with that email. Ask the user to sign up via Better Auth first.",
      },
      { status: 404 }
    );
  }

  if (target.isSuspended) {
    return NextResponse.json(
      { error: "Cannot promote a suspended account. Restore the account first." },
      { status: 409 }
    );
  }

  const [updated] = await auth.ctx.db
    .update(profiles)
    .set({ role: parsed.data.role, updatedAt: new Date() })
    .where(eq(profiles.id, target.id))
    .returning();

  await auth.ctx.db.insert(adminLogs).values({
    actorId: auth.ctx.userId,
    action: "admin.role_granted",
    targetType: "profile",
    targetId: target.id,
    severity: "warning",
    details: {
      email: target.email,
      previousRole: target.role,
      newRole: parsed.data.role,
    },
  });

  return NextResponse.json({ admin: mapProfile(updated) }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = adminManageRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid role update payload." },
      { status: 400 }
    );
  }

  const { userId, role, is_suspended } = parsed.data;
  if (userId === auth.ctx.userId) {
    return NextResponse.json(
      { error: "You cannot demote or suspend your own Super Admin account." },
      { status: 400 }
    );
  }

  const [target] = await auth.ctx.db
    .select()
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);

  if (!target) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }

  const removingSuperAdmin =
    isSuperAdminRole(target.role) &&
    (role !== "super_admin" || is_suspended === true);

  if (removingSuperAdmin) {
    const activeSupers = await auth.ctx.db
      .select({ id: profiles.id })
      .from(profiles)
      .where(and(eq(profiles.role, "super_admin"), eq(profiles.isSuspended, false)));

    if (activeSupers.length <= 1) {
      return NextResponse.json(
        { error: "Cannot demote or suspend the last active Super Admin." },
        { status: 409 }
      );
    }
  }

  const [updated] = await auth.ctx.db
    .update(profiles)
    .set({
      role,
      ...(is_suspended !== undefined ? { isSuspended: is_suspended } : {}),
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, userId))
    .returning();

  await auth.ctx.db.insert(adminLogs).values({
    actorId: auth.ctx.userId,
    action: role === "user" ? "admin.role_revoked" : "admin.role_changed",
    targetType: "profile",
    targetId: userId,
    severity: "warning",
    details: {
      email: target.email,
      previousRole: target.role,
      newRole: role,
      ...(is_suspended !== undefined ? { is_suspended } : {}),
    },
  });

  return NextResponse.json({ admin: mapProfile(updated) });
}
