import { NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth/server";
import { ensureUserProfile } from "@/lib/security/auth-guard";
import { isNeonAuthConfigured, isNeonDatabaseConfigured } from "@/lib/env";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const next = searchParams.get("next") ?? "/dashboard";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  if (!isNeonAuthConfigured() || !isNeonDatabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?setup=required`);
  }

  const user = await getCurrentSessionUser();
  if (!user) {
    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
  }

  const profile = await ensureUserProfile(user);
  if (!profile.onboarding_completed && safeNext === "/dashboard") {
    return NextResponse.redirect(`${origin}/onboarding`);
  }

  return NextResponse.redirect(`${origin}${safeNext}`);
}
