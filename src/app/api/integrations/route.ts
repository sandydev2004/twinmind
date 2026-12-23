import { NextResponse, type NextRequest } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { integrations } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { isValidUuid } from "@/lib/utils";
import { mapIntegration } from "@/lib/db/mappers";

const createIntegrationSchema = z.object({
  provider: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(100),
  website_id: z.string().uuid().optional().nullable(),
  config: z.record(z.string(), z.unknown()).default({}),
});

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select()
    .from(integrations)
    .where(eq(integrations.ownerId, auth.ctx.userId))
    .orderBy(desc(integrations.createdAt));

  return NextResponse.json({ integrations: rows.map(mapIntegration) });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createIntegrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid integration config." },
      { status: 400 }
    );
  }

  const [created] = await auth.ctx.db
    .insert(integrations)
    .values({
      ownerId: auth.ctx.userId,
      websiteId: parsed.data.website_id || null,
      provider: parsed.data.provider,
      name: parsed.data.name,
      config: parsed.data.config,
      status: "pending",
    })
    .returning();

  return NextResponse.json({ integration: mapIntegration(created) }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id || !isValidUuid(id)) {
    return NextResponse.json({ error: "Valid integration ID required." }, { status: 400 });
  }

  await auth.ctx.db
    .delete(integrations)
    .where(and(eq(integrations.id, id), eq(integrations.ownerId, auth.ctx.userId)));

  return NextResponse.json({ success: true });
}
