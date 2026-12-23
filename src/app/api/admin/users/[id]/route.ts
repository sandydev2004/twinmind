import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { adminLogs, profiles } from "@/db";
import { isSuperAdminRole, requireAdmin } from "@/lib/security/auth-guard";
import { adminUpdateUserSchema } from "@/lib/validation/schemas";
import { mapProfile } from "@/lib/db/mappers";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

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

  const [target] = await auth.ctx.db
    .select()
    .from(profiles)
    .where(eq(profiles.id, id))
    .limit(1);

  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const callerIsSuper = isSuperAdminRole(auth.ctx.profile.role);

  if (parsed.data.role !== undefined && !callerIsSuper) {
    return NextResponse.json(
      { error: "Only a Super Admin can grant or revoke admin roles." },
      { status: 403 }
    );
  }

  if (isSuperAdminRole(target.role) && !callerIsSuper) {
    return NextResponse.json(
      { error: "Only a Super Admin can modify a Super Admin account." },
      { status: 403 }
    );
  }

  const removingSuperAdmin =
    isSuperAdminRole(target.role) &&
    ((parsed.data.role !== undefined && parsed.data.role !== "super_admin") ||
      parsed.data.is_suspended === true);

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
      ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
      ...(parsed.data.is_suspended !== undefined
        ? { isSuspended: parsed.data.is_suspended }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, id))
    .returning();

  await auth.ctx.db.insert(adminLogs).values({
    actorId: auth.ctx.userId,
    action: "user.updated",
    targetType: "profile",
    targetId: id,
    severity: parsed.data.is_suspended || parsed.data.role ? "warning" : "info",
    details: { previousRole: target.role, ...parsed.data },
  });

  return NextResponse.json({ user: mapProfile(updated) });
}
