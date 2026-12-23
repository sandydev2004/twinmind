import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types/database";

export interface AuthContext {
  userId: string;
  email: string;
  profile: Profile;
  supabase: Awaited<ReturnType<typeof createClient>>;
}

export type AuthGuardResult =
  | { ok: true; ctx: AuthContext }
  | { ok: false; response: NextResponse };

export function checkRoleAccess(
  profile: Pick<Profile, "role" | "is_suspended"> | null,
  requiredRole: "user" | "admin"
): { allowed: boolean; status: number; message: string } {
  if (!profile) {
    return { allowed: false, status: 401, message: "Authentication required." };
  }
  if (profile.is_suspended) {
    return { allowed: false, status: 403, message: "Your account has been suspended." };
  }
  if (requiredRole === "admin" && profile.role !== "admin") {
    return { allowed: false, status: 403, message: "Admin privileges required." };
  }
  return { allowed: true, status: 200, message: "OK" };
}

export async function requireUser(): Promise<AuthGuardResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Supabase is not configured on this server.",
          code: "SUPABASE_NOT_CONFIGURED",
        },
        { status: 503 }
      ),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return {
      ok: false,
      response: NextResponse.json({ error: "User profile not found." }, { status: 403 }),
    };
  }

  const access = checkRoleAccess(profile as Profile, "user");
  if (!access.allowed) {
    return {
      ok: false,
      response: NextResponse.json({ error: access.message }, { status: access.status }),
    };
  }

  return {
    ok: true,
    ctx: {
      userId: user.id,
      email: user.email || profile.email,
      profile: profile as Profile,
      supabase,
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
