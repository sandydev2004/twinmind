import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { updateLeadSchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid lead update." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.ctx.supabase
    .from("leads")
    .update({
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes || null } : {}),
    })
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  return NextResponse.json({ lead: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { error } = await auth.ctx.supabase
    .from("leads")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId);

  if (error) {
    return NextResponse.json({ error: "Failed to delete lead." }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
