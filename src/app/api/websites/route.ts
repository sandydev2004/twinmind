import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { subscriptions, websites } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { createWebsiteSchema } from "@/lib/validation/schemas";
import { assertSafeUrl } from "@/lib/security/ssrf";
import { canAddWebsite, canUseAutoRescan, getPlanDefinition } from "@/lib/billing/plans";
import { mapWebsite } from "@/lib/db/mappers";
import { generateToken } from "@/lib/utils";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select()
    .from(websites)
    .where(eq(websites.ownerId, auth.ctx.userId))
    .orderBy(desc(websites.createdAt));

  return NextResponse.json({ websites: rows.map(mapWebsite) });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createWebsiteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid website details." },
      { status: 400 }
    );
  }

  let validated;
  try {
    validated = await assertSafeUrl(parsed.data.url);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid website URL." },
      { status: 400 }
    );
  }

  const [[sub], [countRow]] = await Promise.all([
    auth.ctx.db
      .select({ plan: subscriptions.plan })
      .from(subscriptions)
      .where(eq(subscriptions.userId, auth.ctx.userId))
      .limit(1),
    auth.ctx.db
      .select({ count: sql<number>`count(*)::int` })
      .from(websites)
      .where(eq(websites.ownerId, auth.ctx.userId)),
  ]);

  const plan = (sub?.plan || "free") as PlanTier;
  const planDef = getPlanDefinition(plan);

  if (!canAddWebsite(plan, countRow?.count ?? 0)) {
    return NextResponse.json(
      {
        error: `Your ${planDef.name} plan allows up to ${planDef.limits.maxWebsites} website(s). Upgrade your plan to add more.`,
        code: "PLAN_LIMIT_REACHED",
      },
      { status: 403 }
    );
  }

  const rescanSchedule =
    parsed.data.rescan_schedule !== "manual" && !canUseAutoRescan(plan)
      ? "manual"
      : parsed.data.rescan_schedule;

  const token = generateToken("twinmind-verify=", 18);
  const displayName =
    parsed.data.display_name?.trim() || validated.hostname.replace(/^www\./, "");

  try {
    const [created] = await auth.ctx.db
      .insert(websites)
      .values({
        ownerId: auth.ctx.userId,
        url: validated.url.toString(),
        normalizedOrigin: validated.normalizedOrigin,
        hostname: validated.hostname,
        displayName,
        verificationToken: token,
        rescanSchedule,
        maxPages: planDef.limits.maxPagesPerScan,
        scanStatus: "pending",
        scanProgress: 0,
      })
      .returning();

    return NextResponse.json({ website: mapWebsite(created) }, { status: 201 });
  } catch (err) {
    const code = (err as { code?: string; cause?: { code?: string } })?.code ||
      (err as { cause?: { code?: string } })?.cause?.code;
    if (code === "23505") {
      return NextResponse.json(
        { error: "You have already connected this website domain." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Failed to add website." }, { status: 500 });
  }
}
