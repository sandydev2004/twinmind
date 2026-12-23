import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { updateWebsiteSchema } from "@/lib/validation/schemas";
import { canUseAutoRescan } from "@/lib/billing/plans";
import type { PlanTier } from "@/lib/types/database";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { data: website, error } = await auth.ctx.supabase
    .from("websites")
    .select("*")
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .single();

  if (error || !website) {
    return NextResponse.json({ error: "Website not found." }, { status: 404 });
  }

  const [{ data: pages }, { count: chunkCount }] = await Promise.all([
    auth.ctx.supabase
      .from("website_pages")
      .select("*")
      .eq("website_id", id)
      .eq("owner_id", auth.ctx.userId)
      .order("last_crawled_at", { ascending: false })
      .limit(100),
    auth.ctx.supabase
      .from("knowledge_chunks")
      .select("*", { count: "exact", head: true })
      .eq("website_id", id)
      .eq("owner_id", auth.ctx.userId),
  ]);

  return NextResponse.json({
    website,
    pages: pages || [],
    chunkCount: chunkCount ?? 0,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateWebsiteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload." },
      { status: 400 }
    );
  }

  if (parsed.data.rescan_schedule && parsed.data.rescan_schedule !== "manual") {
    const { data: sub } = await auth.ctx.supabase
      .from("subscriptions")
      .select("plan")
      .eq("user_id", auth.ctx.userId)
      .single();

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

  const patch: Record<string, unknown> = {};
  if (parsed.data.display_name !== undefined) patch.display_name = parsed.data.display_name;
  if (parsed.data.rescan_schedule !== undefined) {
    patch.rescan_schedule = parsed.data.rescan_schedule;
    if (parsed.data.rescan_schedule === "manual") {
      patch.next_scan_at = null;
    } else {
      const next = new Date();
      if (parsed.data.rescan_schedule === "daily") next.setDate(next.getDate() + 1);
      else if (parsed.data.rescan_schedule === "weekly") next.setDate(next.getDate() + 7);
      else next.setMonth(next.getMonth() + 1);
      patch.next_scan_at = next.toISOString();
    }
  }

  const { data, error } = await auth.ctx.supabase
    .from("websites")
    .update(patch)
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Website not found or update failed." }, { status: 404 });
  }

  return NextResponse.json({ website: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { error } = await auth.ctx.supabase
    .from("websites")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId);

  if (error) {
    return NextResponse.json({ error: "Failed to delete website." }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
