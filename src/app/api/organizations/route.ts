import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { createOrganizationSchema, inviteMemberSchema } from "@/lib/validation/schemas";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { supabase, userId } = auth.ctx;

  const [orgsRes, membersRes] = await Promise.all([
    supabase
      .from("organizations")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("organization_members")
      .select("*")
      .order("created_at", { ascending: false }),
  ]);

  if (orgsRes.error) {
    return NextResponse.json({ error: "Failed to load organizations." }, { status: 500 });
  }

  return NextResponse.json({
    organizations: orgsRes.data || [],
    members: membersRes.data || [],
    currentUserId: userId,
  });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);

  // Branch 1: Invite team member
  if (body && typeof body === "object" && "organization_id" in body) {
    const parsed = inviteMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid invite request." },
        { status: 400 }
      );
    }

    const { data, error } = await auth.ctx.supabase
      .from("organization_members")
      .insert({
        organization_id: parsed.data.organization_id,
        invited_email: parsed.data.email.toLowerCase(),
        role: parsed.data.role,
        status: "invited",
      })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: "Could not invite member. Ensure you are an organization owner or admin." },
        { status: 403 }
      );
    }

    await auth.ctx.supabase.from("audit_logs").insert({
      actor_id: auth.ctx.userId,
      organization_id: parsed.data.organization_id,
      action: "member_invited",
      resource_type: "organization_members",
      resource_id: data.id,
      metadata: { email: parsed.data.email.toLowerCase(), role: parsed.data.role },
    });

    return NextResponse.json({ member: data }, { status: 201 });
  }

  // Branch 2: Create organization
  const parsed = createOrganizationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid organization name." },
      { status: 400 }
    );
  }

  const slugBase = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const slug = `${slugBase || "org"}-${Math.random().toString(36).slice(2, 7)}`;

  const { data: org, error } = await auth.ctx.supabase
    .from("organizations")
    .insert({
      name: parsed.data.name,
      slug,
      owner_id: auth.ctx.userId,
    })
    .select("*")
    .single();

  if (error || !org) {
    return NextResponse.json({ error: "Could not create organization." }, { status: 500 });
  }

  await auth.ctx.supabase.from("organization_members").insert({
    organization_id: org.id,
    user_id: auth.ctx.userId,
    invited_email: auth.ctx.email,
    role: "owner",
    status: "active",
  });

  return NextResponse.json({ organization: org }, { status: 201 });
}
