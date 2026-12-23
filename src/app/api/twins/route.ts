import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { digitalTwins, subscriptions } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { digitalTwinSchema } from "@/lib/validation/schemas";
import { canAddDigitalTwin, getPlanDefinition } from "@/lib/billing/plans";
import { mapDigitalTwin } from "@/lib/db/mappers";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select()
    .from(digitalTwins)
    .where(eq(digitalTwins.ownerId, auth.ctx.userId))
    .orderBy(desc(digitalTwins.createdAt));

  return NextResponse.json({ twins: rows.map(mapDigitalTwin) });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = digitalTwinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid Digital Twin configuration." },
      { status: 400 }
    );
  }

  const { db, userId } = auth.ctx;
  const [[sub], [countRow]] = await Promise.all([
    db.select({ plan: subscriptions.plan }).from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(digitalTwins)
      .where(eq(digitalTwins.ownerId, userId)),
  ]);

  const plan = (sub?.plan || "free") as PlanTier;
  if (!canAddDigitalTwin(plan, countRow?.count ?? 0)) {
    const def = getPlanDefinition(plan);
    return NextResponse.json(
      {
        error: `Your ${def.name} plan allows up to ${def.limits.maxTwins} AI Digital Twin(s). Upgrade to create more.`,
        code: "PLAN_LIMIT_REACHED",
      },
      { status: 403 }
    );
  }

  const [created] = await db
    .insert(digitalTwins)
    .values({
      ownerId: userId,
      name: parsed.data.name,
      avatarUrl: parsed.data.avatar_url || null,
      businessIdentity: parsed.data.business_identity,
      personality: parsed.data.personality,
      instructions: parsed.data.instructions,
      responseStyle: parsed.data.response_style,
      languagePreference: parsed.data.language_preference,
      greeting: parsed.data.greeting,
      responseBoundaries: parsed.data.response_boundaries,
      aiProvider: "gemini",
      aiModel: parsed.data.ai_model,
      temperature: parsed.data.temperature,
      websiteIds: parsed.data.website_ids,
      isActive: parsed.data.is_active,
    })
    .returning();

  return NextResponse.json({ twin: mapDigitalTwin(created) }, { status: 201 });
}
