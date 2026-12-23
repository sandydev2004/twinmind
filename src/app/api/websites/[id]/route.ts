import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { knowledgeChunks, subscriptions, websitePages, websites } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { updateWebsiteSchema } from "@/lib/validation/schemas";
import { canUseAutoRescan } from "@/lib/billing/plans";
import { isValidUuid } from "@/lib/utils";
import { mapWebsite, mapWebsitePage } from "@/lib/db/mappers";
import type { PlanTier } from "@/lib/types/database";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid website ID." }, { status: 400 });
  }
  const [website] = await auth.ctx.db
    .select()
    .from(websites)
    .where(and(eq(websites.id, id), eq(websites.ownerId, auth.ctx.userId)))
    .limit(1);

  if (!website) {
    return NextResponse.json({ error: "Website not found." }, { status: 404 });
  }

  const [pages, [chunkCount]] = await Promise.all([
    auth.ctx.db
      .select()
      .from(websitePages)
      .where(and(eq(websitePages.websiteId, id), eq(websitePages.ownerId, auth.ctx.userId)))
      .orderBy(desc(websitePages.lastCrawledAt))
      .limit(100),
    auth.ctx.db
      .select({ count: sql<number>`count(*)::int` })
      .from(knowledgeChunks)
      .where(and(eq(knowledgeChunks.websiteId, id), eq(knowledgeChunks.ownerId, auth.ctx.userId))),
  ]);

  return NextResponse.json({
    website: mapWebsite(website),
    pages: pages.map(mapWebsitePage),
    chunkCount: chunkCount?.count ?? 0,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid website ID." }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  const parsed = updateWebsiteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload." },
      { status: 400 }
    );
  }

  if (parsed.data.rescan_schedule && parsed.data.rescan_schedule !== "manual") {
    const [sub] = await auth.ctx.db
      .select({ plan: subscriptions.plan })
      .from(subscriptions)
      .where(eq(subscriptions.userId, auth.ctx.userId))
      .limit(1);

    if (!canUseAutoRescan((sub?.plan || "free") as PlanTier)) {
      return NextResponse.json(
        {
          error: "Automatic scheduled rescans require the Pro or Business plan.",
          code: "PLAN_LIMIT_REACHED",
        },
        { status: 403 }
      );
    }
  }

  const patch: Partial<typeof websites.$inferInsert> = { updatedAt: new Date() };
  if (parsed.data.display_name !== undefined) patch.displayName = parsed.data.display_name;
  if (parsed.data.rescan_schedule !== undefined) {
    patch.rescanSchedule = parsed.data.rescan_schedule;
    if (parsed.data.rescan_schedule === "manual") {
      patch.nextScanAt = null;
    } else {
      const next = new Date();
      if (parsed.data.rescan_schedule === "daily") next.setDate(next.getDate() + 1);
      else if (parsed.data.rescan_schedule === "weekly") next.setDate(next.getDate() + 7);
      else next.setMonth(next.getMonth() + 1);
      patch.nextScanAt = next;
    }
  }

  const [updated] = await auth.ctx.db
    .update(websites)
    .set(patch)
    .where(and(eq(websites.id, id), eq(websites.ownerId, auth.ctx.userId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Website not found or update failed." }, { status: 404 });
  }

  return NextResponse.json({ website: mapWebsite(updated) });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid website ID." }, { status: 400 });
  }
  await auth.ctx.db
    .delete(websites)
    .where(and(eq(websites.id, id), eq(websites.ownerId, auth.ctx.userId)));

  return NextResponse.json({ success: true });
}
