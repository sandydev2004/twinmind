import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { conversations, messages } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { isValidUuid } from "@/lib/utils";
import { mapConversation, mapMessage } from "@/lib/db/mappers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid conversation ID." }, { status: 400 });
  }
  const [conversation] = await auth.ctx.db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.ownerId, auth.ctx.userId)))
    .limit(1);

  if (!conversation) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  const msgRows = await auth.ctx.db
    .select()
    .from(messages)
    .where(and(eq(messages.conversationId, id), eq(messages.ownerId, auth.ctx.userId)))
    .orderBy(asc(messages.createdAt));

  return NextResponse.json({
    conversation: mapConversation(conversation),
    messages: msgRows.map(mapMessage),
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid conversation ID." }, { status: 400 });
  }
  await auth.ctx.db
    .delete(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.ownerId, auth.ctx.userId)));

  return NextResponse.json({ success: true });
}
