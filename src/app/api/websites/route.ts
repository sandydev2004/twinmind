import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { createWebsiteSchema } from "@/lib/validation/schemas";
import { assertSafeUrl } from "@/lib/security/ssrf";
import { canAddWebsite, canUseAutoRescan, getPlanDefinition } from "@/lib/billing/plans";
import { generateToken } from "@/lib/utils";
import type { PlanTier } from "@/lib/types/database";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.ctx.supabase
    .from("websites")
    .select("*")
    .eq("owner_id", auth.ctx.userId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Failed to load websites." }, { status: 500 });
  }

  return NextResponse.json({ websites: data || [] });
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

  // SSRF-safe syntax & DNS validation
  let validated;
  try {
    validated = await assertSafeUrl(parsed.data.url);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid website URL." },
      { status: 400 }
    );
  }

  // Enforce plan limits server-side
  const [{ data: sub }, { count: websiteCount }] = await Promise.all([
    auth.ctx.supabase
      .from("subscriptions")
      .select("plan")
      .eq("user_id", auth.ctx.userId)
      .single(),
    auth.ctx.supabase
      .from("websites")
      .select("*", { count: "exact", head: true })
      .eq("owner_id", auth.ctx.userId),
  ]);

  const plan = (sub?.plan || "free") as PlanTier;
  const planDef = getPlanDefinition(plan);

  if (!canAddWebsite(plan, websiteCount ?? 0)) {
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

  const { data: created, error } = await auth.ctx.supabase
    .from("websites")
    .insert({
      owner_id: auth.ctx.userId,
      url: validated.url.toString(),
      normalized_origin: validated.normalizedOrigin,
      hostname: validated.hostname,
      display_name: displayName,
      verification_token: token,
      rescan_schedule: rescanSchedule,
      max_pages: planDef.limits.maxPagesPerScan,
      scan_status: "pending",
      scan_progress: 0,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "You have already connected this website domain." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Failed to add website." }, { status: 500 });
  }

  return NextResponse.json({ website: created }, { status: 201 });
}
