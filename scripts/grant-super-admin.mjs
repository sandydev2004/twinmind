/**
 * Secure CLI bootstrap tool for granting the first Super Admin role in Neon PostgreSQL.
 *
 * Usage:
 *   npm.cmd run admin:grant -- --email=you@yourdomain.com
 *   npm.cmd run admin:grant -- --email=you@yourdomain.com --role=admin --force
 *   npm.cmd run admin:grant -- --list
 *
 * Security:
 * - Never creates passwords or hardcodes credentials.
 * - Requires the target account to already be registered via Better Auth.
 * - Refuses to add an additional Super Admin without --force once one exists.
 * - Writes an immutable audit log entry to admin_logs.
 * - Never prints database connection strings or secrets.
 */
import dotenv from "dotenv";
import path from "path";
import { neon } from "@neondatabase/serverless";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const args = process.argv.slice(2);
const isList = args.includes("--list");
const force = args.includes("--force");
const emailArg = args.find((a) => a.startsWith("--email="))?.slice("--email=".length).trim().toLowerCase();
const roleArg = args.find((a) => a.startsWith("--role="))?.slice("--role=".length).trim() || "super_admin";

const dbUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!dbUrl) {
  console.error("ERROR: DATABASE_URL_UNPOOLED or DATABASE_URL is missing in .env.local.");
  process.exit(1);
}

const sql = neon(dbUrl);

if (isList) {
  const rows = await sql`
    SELECT id, email, full_name, role, is_suspended, updated_at
    FROM profiles
    WHERE role IN ('super_admin', 'admin')
    ORDER BY
      CASE WHEN role = 'super_admin' THEN 0 ELSE 1 END,
      updated_at DESC
  `;
  if (rows.length === 0) {
    console.log("No Super Admin or Admin accounts exist yet.");
  } else {
    console.log(`Found ${rows.length} privileged account(s):`);
    for (const r of rows) {
      console.log(
        `  - ${r.email} | role=${r.role} | suspended=${r.is_suspended} | name=${r.full_name || "—"}`
      );
    }
  }
  process.exit(0);
}

if (!emailArg || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailArg)) {
  console.error("Usage: npm.cmd run admin:grant -- --email=you@yourdomain.com [--role=super_admin|admin] [--force]");
  console.error("   or: npm.cmd run admin:grant -- --list");
  process.exit(1);
}

if (roleArg !== "super_admin" && roleArg !== "admin") {
  console.error("ERROR: --role must be either 'super_admin' or 'admin'.");
  process.exit(1);
}

const [target] = await sql`
  SELECT id, email, full_name, role, is_suspended
  FROM profiles
  WHERE LOWER(email) = ${emailArg}
  LIMIT 1
`;

if (!target) {
  console.error(`ERROR: No profile found for "${emailArg}".`);
  console.error("Next step: Sign up at /signup (or sign in once at /login) using this email so Better Auth creates the user, then re-run this command.");
  process.exit(1);
}

if (roleArg === "super_admin" && !force) {
  const existingSupers = await sql`
    SELECT id, email
    FROM profiles
    WHERE role = 'super_admin' AND is_suspended = false AND id <> ${target.id}
  `;
  if (existingSupers.length > 0) {
    console.error("ERROR: An active Super Admin already exists.");
    console.error("Use the Admin Management interface at /admin/admins to grant additional roles, or pass --force for emergency CLI recovery.");
    process.exit(1);
  }
}

await sql`
  UPDATE profiles
  SET role = ${roleArg}, is_suspended = false, updated_at = NOW()
  WHERE id = ${target.id}
`;

await sql`
  INSERT INTO admin_logs (actor_id, action, target_type, target_id, severity, details)
  VALUES (
    ${target.id},
    ${"bootstrap." + roleArg + "_granted"},
    'profile',
    ${target.id},
    'warning',
    ${JSON.stringify({
      email: target.email,
      previousRole: target.role,
      newRole: roleArg,
      source: "cli:grant-super-admin",
    })}::jsonb
  )
`;

console.log(`SUCCESS: Granted role="${roleArg}" to ${target.email} (previousRole=${target.role}).`);
console.log("You can now sign in at /admin/login.");
