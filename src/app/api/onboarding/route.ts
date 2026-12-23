import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { profiles } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { onboardingSchema } from "@/lib/validation/schemas";
import { validateWebsiteUrlSyntax } from "@/lib/security/ssrf";
import { mapProfile } from "@/lib/db/mappers";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  return NextResponse.json({ profile: auth.ctx.profile });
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

  const [updated] = await auth.ctx.db
    .update(profiles)
    .set({
      fullName: parsed.data.full_name || auth.ctx.profile.full_name,
      businessName: parsed.data.business_name || null,
      businessType: parsed.data.business_type || null,
      websiteUrl: normalizedUrl,
      onboardingCompleted: true,
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, auth.ctx.userId))
    .returning();

  return NextResponse.json({ profile: mapProfile(updated) });
}
