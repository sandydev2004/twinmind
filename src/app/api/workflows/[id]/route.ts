import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { workflowSchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const body = await request.json().catch(() => null);
  const parsed = workflowSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid workflow update." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.ctx.supabase
    .from("workflows")
    .update(parsed.data)
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Workflow not found." }, { status: 404 });
  }
  return NextResponse.json({ workflow: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const { error } = await auth.ctx.supabase
    .from("workflows")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId);

  if (error) {
    return NextResponse.json({ error: "Failed to delete workflow." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
