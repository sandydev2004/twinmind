import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { notifications } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { mapNotification } from "@/lib/db/mappers";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select()
    .from(notifications)
    .where(eq(notifications.ownerId, auth.ctx.userId))
    .orderBy(desc(notifications.createdAt))
    .limit(40);

  const mapped = rows.map(mapNotification);
  const unreadCount = mapped.filter((n) => !n.is_read).length;
  return NextResponse.json({ notifications: mapped, unreadCount });
}

export async function PATCH(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as { id?: string; markAllRead?: boolean };

  if (body.markAllRead) {
    await auth.ctx.db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.ownerId, auth.ctx.userId), eq(notifications.isRead, false)));
    return NextResponse.json({ success: true });
  }

  if (!body.id) {
    return NextResponse.json({ error: "Notification ID required." }, { status: 400 });
  }

  await auth.ctx.db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, body.id), eq(notifications.ownerId, auth.ctx.userId)));

  return NextResponse.json({ success: true });
}
