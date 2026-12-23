import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/security/auth-guard";

const createIntegrationSchema = z.object({
  provider: z.enum(["webhook", "slack", "zapier", "whatsapp_link", "wordpress", "shopify", "webflow"]),
  name: z.string().trim().min(2).max(100),
  website_id: z.string().uuid().optional().nullable(),
  config: z.record(z.string(), z.unknown()).default({}),
});

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.ctx.supabase
    .from("integrations")
    .select("*")
    .eq("owner_id", auth.ctx.userId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Failed to load integrations." }, { status: 500 });
  }

  return NextResponse.json({ integrations: data || [] });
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

  const { data, error } = await auth.ctx.supabase
    .from("integrations")
    .insert({
      owner_id: auth.ctx.userId,
      website_id: parsed.data.website_id || null,
      provider: parsed.data.provider,
      name: parsed.data.name,
      config: parsed.data.config,
      status: "pending",
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to create integration." }, { status: 500 });
  }

  return NextResponse.json({ integration: data }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Integration ID required." }, { status: 400 });
  }

  const { error } = await auth.ctx.supabase
    .from("integrations")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.ctx.userId);

  if (error) {
    return NextResponse.json({ error: "Failed to delete integration." }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
