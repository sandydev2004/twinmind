import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { leads } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { updateLeadSchema } from "@/lib/validation/schemas";
import { mapLead } from "@/lib/db/mappers";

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

  const [updated] = await auth.ctx.db
    .update(leads)
    .set({
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes || null } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(leads.id, id), eq(leads.ownerId, auth.ctx.userId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }
  return NextResponse.json({ lead: mapLead(updated) });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  await auth.ctx.db
    .delete(leads)
    .where(and(eq(leads.id, id), eq(leads.ownerId, auth.ctx.userId)));

  return NextResponse.json({ success: true });
}
