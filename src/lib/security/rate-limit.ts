import crypto from "crypto";

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();
const MAX_BUCKETS = 10_000;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

/**
 * In-memory sliding-window rate limiter.
 * Note: For multi-instance horizontal scaling on Vercel, swap the backing store
 * for Upstash Redis / Supabase RPC with the same interface.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now()
): RateLimitResult {
  if (buckets.size > MAX_BUCKETS) {
    // Evict expired keys opportunistically
    for (const [k, v] of buckets.entries()) {
      const fresh = v.timestamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) buckets.delete(k);
      else v.timestamps = fresh;
    }
  }

  const entry = buckets.get(key) ?? { timestamps: [] };
  const valid = entry.timestamps.filter((t) => now - t < windowMs);

  if (valid.length >= limit) {
    const oldest = valid[0];
    return {
      allowed: false,
      remaining: 0,
      resetAt: oldest + windowMs,
    };
  }

  valid.push(now);
  entry.timestamps = valid;
  buckets.set(key, entry);

  return {
    allowed: true,
    remaining: Math.max(0, limit - valid.length),
    resetAt: now + windowMs,
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") || "unknown";
}

export function hashIdentifier(value: string): string {
  const salt = process.env.RATE_LIMIT_SALT || "twinmind-default-salt";
  return crypto.createHash("sha256").update(`${salt}:${value}`).digest("hex").slice(0, 24);
}
