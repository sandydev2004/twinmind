import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { updateSettingsSchema } from "@/lib/validation/schemas";
import { validateWebsiteUrlSyntax } from "@/lib/security/ssrf";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  return NextResponse.json({ profile: auth.ctx.profile });
}

export async function PATCH(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid settings data." },
      { status: 400 }
    );
  }

  const patch: Record<string, unknown> = {};
  if (parsed.data.full_name !== undefined) patch.full_name = parsed.data.full_name;
  if (parsed.data.business_name !== undefined) patch.business_name = parsed.data.business_name || null;
  if (parsed.data.business_type !== undefined) patch.business_type = parsed.data.business_type || null;
  if (parsed.data.retention_days !== undefined) patch.retention_days = parsed.data.retention_days;

  if (parsed.data.website_url !== undefined) {
    if (parsed.data.website_url.trim()) {
      try {
        patch.website_url = validateWebsiteUrlSyntax(parsed.data.website_url).url.toString();
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Invalid website URL." },
          { status: 400 }
        );
      }
    } else {
      patch.website_url = null;
    }
  }

  const { data, error } = await auth.ctx.supabase
    .from("profiles")
    .update(patch)
    .eq("id", auth.ctx.userId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to update settings." }, { status: 500 });
  }

  return NextResponse.json({ profile: data });
}
