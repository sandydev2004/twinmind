import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { digitalTwinSchema } from "@/lib/validation/schemas";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const { data, error } = await auth.ctx.supabase
    .from("digital_twins")
    .select("*")
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Digital Twin not found." }, { status: 404 });
  }
  return NextResponse.json({ twin: data });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const body = await request.json().catch(() => null);
  const parsed = digitalTwinSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid Digital Twin update." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.ctx.supabase
    .from("digital_twins")
    .update({
      ...parsed.data,
      ...(parsed.data.avatar_url !== undefined ? { avatar_url: parsed.data.avatar_url || null } : {}),
    })
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Digital Twin not found." }, { status: 404 });
  }
  return NextResponse.json({ twin: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const { error } = await auth.ctx.supabase
    .from("digital_twins")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId);

  if (error) {
    return NextResponse.json({ error: "Failed to delete Digital Twin." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
