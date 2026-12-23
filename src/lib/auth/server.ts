import { createNeonAuth, type NeonAuth } from "@neondatabase/auth/next/server";
import { isNeonAuthConfigured } from "@/lib/env";

let cachedAuth: NeonAuth | null = null;
let cachedKey: string | null = null;

/**
 * Lazily creates the Neon Managed Better Auth server instance.
 * Returning it lazily prevents `next build` from throwing when
 * NEON_AUTH_BASE_URL or NEON_AUTH_COOKIE_SECRET are not yet configured.
 */
export function getNeonAuth(): NeonAuth {
  if (!isNeonAuthConfigured()) {
    throw new Error(
      "Neon Managed Better Auth is not configured. Set NEON_AUTH_BASE_URL and a 32+ character NEON_AUTH_COOKIE_SECRET."
    );
  }
  const baseUrl = process.env.NEON_AUTH_BASE_URL!;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET!;
  const cacheKey = `${baseUrl}|${secret.length}`;

  if (!cachedAuth || cachedKey !== cacheKey) {
    cachedAuth = createNeonAuth({
      baseUrl,
      cookies: {
        secret,
        sessionDataTtl: 300,
      },
    });
    cachedKey = cacheKey;
  }
  return cachedAuth;
}

export interface SessionUser {
  id: string;
  email: string;
  name?: string | null;
  emailVerified?: boolean;
}

export async function getCurrentSessionUser(): Promise<SessionUser | null> {
  if (!isNeonAuthConfigured()) return null;
  try {
    const auth = getNeonAuth();
    const res = await auth.getSession();
    const user = res?.data?.user;
    if (!user?.id || !user?.email) return null;
    return {
      id: String(user.id),
      email: String(user.email),
      name: user.name ? String(user.name) : null,
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}
