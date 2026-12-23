import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, profiles, subscriptions, type AppDatabase } from "@/db";
import { getCurrentSessionUser } from "@/lib/auth/server";
import { isNeonAuthConfigured, isNeonDatabaseConfigured } from "@/lib/env";
import { mapProfile } from "@/lib/db/mappers";
import type { Profile } from "@/lib/types/database";

export interface AuthContext {
  userId: string;
  email: string;
  profile: Profile;
  db: AppDatabase;
}

export type AuthGuardResult =
  | { ok: true; ctx: AuthContext }
  | { ok: false; response: NextResponse };

export function isAdminRole(role: string | null | undefined): boolean {
  return role === "admin" || role === "super_admin";
}

export function isSuperAdminRole(role: string | null | undefined): boolean {
  return role === "super_admin";
}

export function checkRoleAccess(
  profile: Pick<Profile, "role" | "is_suspended"> | null,
  requiredRole: "user" | "admin" | "super_admin"
): { allowed: boolean; status: number; message: string } {
  if (!profile) {
    return { allowed: false, status: 401, message: "Authentication required." };
  }
  if (profile.is_suspended) {
    return { allowed: false, status: 403, message: "Your account has been suspended." };
  }
  if (requiredRole === "super_admin" && !isSuperAdminRole(profile.role)) {
    return { allowed: false, status: 403, message: "Super Admin privileges required." };
  }
  if (requiredRole === "admin" && !isAdminRole(profile.role)) {
    return { allowed: false, status: 403, message: "Admin privileges required." };
  }
  return { allowed: true, status: 200, message: "OK" };
}

/**
 * Ensures an authenticated Neon Managed Better Auth user has matching
 * `profiles` and `subscriptions` rows in Neon PostgreSQL (replacing the
 * Supabase `on_auth_user_created` database trigger).
 */
export async function ensureUserProfile(user: {
  id: string;
  email: string;
  name?: string | null;
}): Promise<Profile> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, user.id))
    .limit(1);

  if (existing) {
    return mapProfile(existing);
  }

  const fallbackName = user.name?.trim() || user.email.split("@")[0] || "User";
  await db
    .insert(profiles)
    .values({
      id: user.id,
      email: user.email,
      fullName: fallbackName,
      role: "user",
    })
    .onConflictDoNothing();

  await db
    .insert(subscriptions)
    .values({
      userId: user.id,
      plan: "free",
      status: "active",
      provider: "none",
    })
    .onConflictDoNothing();

  const [created] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, user.id))
    .limit(1);

  if (!created) {
    throw new Error("Could not provision user profile.");
  }

  return mapProfile(created);
}

export async function requireUser(): Promise<AuthGuardResult> {
  if (!isNeonDatabaseConfigured() || !isNeonAuthConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "Neon PostgreSQL / Better Auth is not configured on this server. Set DATABASE_URL, NEON_AUTH_BASE_URL, and NEON_AUTH_COOKIE_SECRET.",
          code: "NEON_NOT_CONFIGURED",
        },
        { status: 503 }
      ),
    };
  }

  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }

  const profile = await ensureUserProfile(sessionUser);
  const access = checkRoleAccess(profile, "user");
  if (!access.allowed) {
    return {
      ok: false,
      response: NextResponse.json({ error: access.message }, { status: access.status }),
    };
  }

  return {
    ok: true,
    ctx: {
      userId: sessionUser.id,
      email: sessionUser.email,
      profile,
      db: getDb(),
    },
  };
}

export async function requireAdmin(): Promise<AuthGuardResult> {
  const result = await requireUser();
  if (!result.ok) return result;

  const access = checkRoleAccess(result.ctx.profile, "admin");
  if (!access.allowed) {
    return {
      ok: false,
      response: NextResponse.json({ error: access.message }, { status: access.status }),
    };
  }

  return result;
}

export async function requireSuperAdmin(): Promise<AuthGuardResult> {
  const result = await requireUser();
  if (!result.ok) return result;

  const access = checkRoleAccess(result.ctx.profile, "super_admin");
  if (!access.allowed) {
    return {
      ok: false,
      response: NextResponse.json({ error: access.message }, { status: access.status }),
    };
  }

  return result;
}
