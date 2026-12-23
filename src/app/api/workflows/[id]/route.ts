import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { workflows } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { workflowSchema } from "@/lib/validation/schemas";
import { isValidUuid } from "@/lib/utils";
import { mapWorkflow } from "@/lib/db/mappers";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid workflow ID." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = workflowSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid workflow update." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const patch: Partial<typeof workflows.$inferInsert> = { updatedAt: new Date() };
  if (d.name !== undefined) patch.name = d.name;
  if (d.description !== undefined) patch.description = d.description;
  if (d.twin_id !== undefined) patch.twinId = d.twin_id || null;
  if (d.trigger_type !== undefined) patch.triggerType = d.trigger_type;
  if (d.trigger_config !== undefined) patch.triggerConfig = d.trigger_config;
  if (d.steps !== undefined) patch.steps = d.steps as unknown as Array<Record<string, unknown>>;
  if (d.is_active !== undefined) patch.isActive = d.is_active;

  const [updated] = await auth.ctx.db
    .update(workflows)
    .set(patch)
    .where(and(eq(workflows.id, id), eq(workflows.ownerId, auth.ctx.userId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Workflow not found." }, { status: 404 });
  }
  return NextResponse.json({ workflow: mapWorkflow(updated) });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid workflow ID." }, { status: 400 });
  }

  await auth.ctx.db
    .delete(workflows)
    .where(and(eq(workflows.id, id), eq(workflows.ownerId, auth.ctx.userId)));

  return NextResponse.json({ success: true });
}
