import { NextResponse } from "next/server";
import { requireUser } from "@/lib/security/auth-guard";
import { onboardingSchema } from "@/lib/validation/schemas";
import { validateWebsiteUrlSyntax } from "@/lib/security/ssrf";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  return NextResponse.json({
    profile: auth.ctx.profile,
  });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid onboarding details." },
      { status: 400 }
    );
  }

  let normalizedUrl: string | null = null;
  if (parsed.data.website_url && parsed.data.website_url.trim()) {
    try {
      const valid = validateWebsiteUrlSyntax(parsed.data.website_url);
      normalizedUrl = valid.url.toString();
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid website URL." },
        { status: 400 }
      );
    }
  }

  const { data: updated, error } = await auth.ctx.supabase
    .from("profiles")
    .update({
      full_name: parsed.data.full_name || auth.ctx.profile.full_name,
      business_name: parsed.data.business_name || null,
      business_type: parsed.data.business_type || null,
      website_url: normalizedUrl,
      onboarding_completed: true,
    })
    .eq("id", auth.ctx.userId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to save onboarding details." }, { status: 500 });
  }

  return NextResponse.json({ profile: updated });
}
