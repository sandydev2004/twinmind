import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { adminLogs, profiles } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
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

  if (!updated) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  await auth.ctx.db.insert(adminLogs).values({
    actorId: auth.ctx.userId,
    action: "user.updated",
    targetType: "profile",
    targetId: id,
    severity: parsed.data.is_suspended ? "warning" : "info",
    details: parsed.data,
  });

  return NextResponse.json({ user: mapProfile(updated) });
}
