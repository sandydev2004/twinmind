/**
 * Safe Neon connectivity & environment readiness checker.
 * NEVER prints secret values, tokens, or connection strings.
 */
import dotenv from "dotenv";
import path from "path";
import { neon } from "@neondatabase/serverless";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

function status(val, validator) {
  if (!val || val.trim() === "") return "MISSING";
  if (validator && !validator(val)) return "INVALID";
  return "CONFIGURED";
}

const checks = {
  DATABASE_URL: status(
    process.env.DATABASE_URL,
    (v) => /^postgres(ql)?:\/\//.test(v) && !v.includes("your-neon-host")
  ),
  DATABASE_URL_UNPOOLED: status(
    process.env.DATABASE_URL_UNPOOLED,
    (v) => /^postgres(ql)?:\/\//.test(v) && !v.includes("your-neon-host")
  ),
  NEON_AUTH_BASE_URL: status(
    process.env.NEON_AUTH_BASE_URL,
    (v) => /^https?:\/\//.test(v) && !v.includes("your-neon-auth-url")
  ),
  NEON_AUTH_COOKIE_SECRET: status(
    process.env.NEON_AUTH_COOKIE_SECRET,
    (v) => v.length >= 32 && !v.includes("replace-with-")
  ),
  AWS_ENDPOINT_URL_S3: status(process.env.AWS_ENDPOINT_URL_S3),
  AWS_S3_BUCKET_NAME: status(process.env.AWS_S3_BUCKET_NAME),
  AWS_ACCESS_KEY_ID: status(process.env.AWS_ACCESS_KEY_ID),
  AWS_SECRET_ACCESS_KEY: status(process.env.AWS_SECRET_ACCESS_KEY),
  GEMINI_API_KEY: status(
    process.env.GEMINI_API_KEY,
    (v) => v.length > 10 && !v.includes("your-gemini-api-key")
  ),
};

console.log("=== TwinMind AI Neon Environment Status (values redacted) ===");
for (const [key, state] of Object.entries(checks)) {
  console.log(`  ${key}: ${state}`);
}

if (checks.DATABASE_URL !== "CONFIGURED") {
  console.log("\nRESULT: Cannot test live database connection until DATABASE_URL is set in .env.local.");
  process.exit(1);
}

try {
  const sql = neon(process.env.DATABASE_URL);
  const [ping] = await sql`SELECT 1 AS ok, current_database() AS db_name`;
  const exts = await sql`
    SELECT extname, extversion
    FROM pg_extension
    WHERE extname IN ('pgcrypto', 'vector')
    ORDER BY extname
  `;
  const tables = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name
  `;
  const [fks] = await sql`
    SELECT count(*)::int AS fk_count
    FROM information_schema.table_constraints
    WHERE constraint_schema = 'public' AND constraint_type = 'FOREIGN KEY'
  `;
  const [idxs] = await sql`
    SELECT count(*)::int AS idx_count
    FROM pg_indexes
    WHERE schemaname = 'public'
  `;
  const hnsw = await sql`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public' AND indexdef ILIKE '%hnsw%'
  `;

  console.log("\n=== Live Neon PostgreSQL Check ===");
  console.log(`  Connection: OK (SELECT 1 -> ${ping?.ok})`);
  console.log(`  Database name: ${ping?.db_name}`);
  console.log(
    `  Extensions: ${exts.length > 0 ? exts.map((e) => `${e.extname}@${e.extversion}`).join(", ") : "NONE"}`
  );
  console.log(`  Public tables (${tables.length}): ${tables.map((t) => t.table_name).join(", ")}`);
  console.log(`  Foreign keys: ${fks?.fk_count ?? 0}`);
  console.log(`  Total indexes: ${idxs?.idx_count ?? 0}`);
  console.log(
    `  HNSW vector index: ${hnsw.length > 0 ? hnsw.map((h) => h.indexname).join(", ") : "MISSING"}`
  );
  process.exit(0);
} catch (err) {
  const safeMsg = String(err instanceof Error ? err.message : err).replace(
    /postgres(ql)?:\/\/\S+/gi,
    "postgresql://[REDACTED]"
  );
  console.error("\n=== Live Neon PostgreSQL Check FAILED ===");
  console.error(`  Error: ${safeMsg}`);
  process.exit(1);
}
