import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { messages } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { messageFeedbackSchema } from "@/lib/validation/schemas";
import { isValidUuid } from "@/lib/utils";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid message ID." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = messageFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Feedback must be 'up' or 'down'." }, { status: 400 });
  }

  const [updated] = await auth.ctx.db
    .update(messages)
    .set({ feedback: parsed.data.feedback })
    .where(and(eq(messages.id, id), eq(messages.ownerId, auth.ctx.userId)))
    .returning({ id: messages.id, feedback: messages.feedback });

  if (!updated) {
    return NextResponse.json({ error: "Message not found." }, { status: 404 });
  }
  return NextResponse.json({ message: updated });
}
