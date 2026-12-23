import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { data: conversation, error } = await auth.ctx.supabase
    .from("conversations")
    .select("*")
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .single();

  if (error || !conversation) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  const { data: messages } = await auth.ctx.supabase
    .from("messages")
    .select("*")
    .eq("conversation_id", id)
    .eq("owner_id", auth.ctx.userId)
    .order("created_at", { ascending: true });

  return NextResponse.json({ conversation, messages: messages || [] });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { error } = await auth.ctx.supabase
    .from("conversations")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId);

  if (error) {
    return NextResponse.json({ error: "Failed to delete conversation." }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
