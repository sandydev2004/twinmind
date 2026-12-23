import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { profiles } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { updateSettingsSchema } from "@/lib/validation/schemas";
import { validateWebsiteUrlSyntax } from "@/lib/security/ssrf";
import { mapProfile } from "@/lib/db/mappers";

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

  const patch: Partial<typeof profiles.$inferInsert> = { updatedAt: new Date() };
  if (parsed.data.full_name !== undefined) patch.fullName = parsed.data.full_name;
  if (parsed.data.business_name !== undefined) patch.businessName = parsed.data.business_name || null;
  if (parsed.data.business_type !== undefined) patch.businessType = parsed.data.business_type || null;
  if (parsed.data.retention_days !== undefined) patch.retentionDays = parsed.data.retention_days;

  if (parsed.data.website_url !== undefined) {
    if (parsed.data.website_url.trim()) {
      try {
        patch.websiteUrl = validateWebsiteUrlSyntax(parsed.data.website_url).url.toString();
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Invalid website URL." },
          { status: 400 }
        );
      }
    } else {
      patch.websiteUrl = null;
    }
  }

  const [updated] = await auth.ctx.db
    .update(profiles)
    .set(patch)
    .where(eq(profiles.id, auth.ctx.userId))
    .returning();

  return NextResponse.json({ profile: mapProfile(updated) });
}
