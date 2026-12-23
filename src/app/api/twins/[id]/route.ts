import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { digitalTwins } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { digitalTwinSchema } from "@/lib/validation/schemas";
import { isValidUuid } from "@/lib/utils";
import { mapDigitalTwin } from "@/lib/db/mappers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid Digital Twin ID." }, { status: 400 });
  }

  const [twin] = await auth.ctx.db
    .select()
    .from(digitalTwins)
    .where(and(eq(digitalTwins.id, id), eq(digitalTwins.ownerId, auth.ctx.userId)))
    .limit(1);

  if (!twin) {
    return NextResponse.json({ error: "Digital Twin not found." }, { status: 404 });
  }
  return NextResponse.json({ twin: mapDigitalTwin(twin) });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid Digital Twin ID." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = digitalTwinSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid Digital Twin update." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const patch: Partial<typeof digitalTwins.$inferInsert> = { updatedAt: new Date() };
  if (d.name !== undefined) patch.name = d.name;
  if (d.avatar_url !== undefined) patch.avatarUrl = d.avatar_url || null;
  if (d.business_identity !== undefined) patch.businessIdentity = d.business_identity;
  if (d.personality !== undefined) patch.personality = d.personality;
  if (d.instructions !== undefined) patch.instructions = d.instructions;
  if (d.response_style !== undefined) patch.responseStyle = d.response_style;
  if (d.language_preference !== undefined) patch.languagePreference = d.language_preference;
  if (d.greeting !== undefined) patch.greeting = d.greeting;
  if (d.response_boundaries !== undefined) patch.responseBoundaries = d.response_boundaries;
  if (d.ai_model !== undefined) patch.aiModel = d.ai_model;
  if (d.temperature !== undefined) patch.temperature = d.temperature;
  if (d.website_ids !== undefined) patch.websiteIds = d.website_ids;
  if (d.is_active !== undefined) patch.isActive = d.is_active;

  const [updated] = await auth.ctx.db
    .update(digitalTwins)
    .set(patch)
    .where(and(eq(digitalTwins.id, id), eq(digitalTwins.ownerId, auth.ctx.userId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Digital Twin not found." }, { status: 404 });
  }
  return NextResponse.json({ twin: mapDigitalTwin(updated) });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid Digital Twin ID." }, { status: 400 });
  }

  await auth.ctx.db
    .delete(digitalTwins)
    .where(and(eq(digitalTwins.id, id), eq(digitalTwins.ownerId, auth.ctx.userId)));

  return NextResponse.json({ success: true });
}
