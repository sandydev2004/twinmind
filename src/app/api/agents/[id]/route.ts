import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { aiAgents } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { aiAgentSchema } from "@/lib/validation/schemas";
import { isValidUuid } from "@/lib/utils";
import { mapAiAgent } from "@/lib/db/mappers";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid AI agent ID." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = aiAgentSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid AI agent update." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const patch: Partial<typeof aiAgents.$inferInsert> = { updatedAt: new Date() };
  if (d.name !== undefined) patch.name = d.name;
  if (d.description !== undefined) patch.description = d.description;
  if (d.twin_id !== undefined) patch.twinId = d.twin_id || null;
  if (d.system_prompt !== undefined) patch.systemPrompt = d.system_prompt;
  if (d.permissions !== undefined) patch.permissions = d.permissions;
  if (d.requires_approval_for_external !== undefined) {
    patch.requiresApprovalForExternal = d.requires_approval_for_external;
  }
  if (d.is_enabled !== undefined) patch.isEnabled = d.is_enabled;

  const [updated] = await auth.ctx.db
    .update(aiAgents)
    .set(patch)
    .where(and(eq(aiAgents.id, id), eq(aiAgents.ownerId, auth.ctx.userId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "AI agent not found." }, { status: 404 });
  }
  return NextResponse.json({ agent: mapAiAgent(updated) });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid AI agent ID." }, { status: 400 });
  }

  await auth.ctx.db
    .delete(aiAgents)
    .where(and(eq(aiAgents.id, id), eq(aiAgents.ownerId, auth.ctx.userId)));

  return NextResponse.json({ success: true });
}
