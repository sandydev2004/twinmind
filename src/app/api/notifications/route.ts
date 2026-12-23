import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.ctx.supabase
    .from("notifications")
    .select("*")
    .eq("owner_id", auth.ctx.userId)
    .order("created_at", { ascending: false })
    .limit(40);

  if (error) {
    return NextResponse.json({ error: "Failed to load notifications." }, { status: 500 });
  }

  const unreadCount = (data || []).filter((n) => !n.is_read).length;
  return NextResponse.json({ notifications: data || [], unreadCount });
}

export async function PATCH(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as { id?: string; markAllRead?: boolean };

  if (body.markAllRead) {
    await auth.ctx.supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("owner_id", auth.ctx.userId)
      .eq("is_read", false);
    return NextResponse.json({ success: true });
  }

  if (!body.id) {
    return NextResponse.json({ error: "Notification ID required." }, { status: 400 });
  }

  await auth.ctx.supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", body.id)
    .eq("owner_id", auth.ctx.userId);

  return NextResponse.json({ success: true });
}
