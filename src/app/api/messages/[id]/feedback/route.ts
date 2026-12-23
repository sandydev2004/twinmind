import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { messageFeedbackSchema } from "@/lib/validation/schemas";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const body = await request.json().catch(() => null);
  const parsed = messageFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Feedback must be 'up' or 'down'." }, { status: 400 });
  }

  const { data, error } = await auth.ctx.supabase
    .from("messages")
    .update({ feedback: parsed.data.feedback })
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .select("id, feedback")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Message not found." }, { status: 404 });
  }
  return NextResponse.json({ message: data });
}
