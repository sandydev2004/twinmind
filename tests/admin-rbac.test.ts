import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { checkRoleAccess, isAdminRole, isSuperAdminRole } from "@/lib/security/auth-guard";
import { GET as sessionGET } from "@/app/api/admin/session/route";
import {
  GET as adminsGET,
  POST as adminsPOST,
  PATCH as adminsPATCH,
} from "@/app/api/admin/admins/route";
import { GET as overviewGET } from "@/app/api/admin/overview/route";
import { GET as orgsGET } from "@/app/api/admin/organizations/route";
import { GET as revenueGET } from "@/app/api/admin/revenue/route";
import { GET as aiUsageGET } from "@/app/api/admin/ai-usage/route";
import { GET as geminiGET } from "@/app/api/admin/gemini/route";
import { GET as chatbotsGET, PATCH as chatbotsPATCH } from "@/app/api/admin/chatbots/route";
import { GET as agentsGET } from "@/app/api/admin/agents/route";
import { GET as workflowsGET } from "@/app/api/admin/workflows/route";
import { GET as storageGET } from "@/app/api/admin/storage/route";
import { GET as securityGET } from "@/app/api/admin/security/route";
import { GET as settingsGET } from "@/app/api/admin/settings/route";
import { GET as logsGET } from "@/app/api/admin/logs/route";

const ADMIN_GET_ROUTES: Array<{ name: string; handler: () => Promise<Response> }> = [
  { name: "/api/admin/session", handler: sessionGET },
  { name: "/api/admin/admins", handler: adminsGET },
  { name: "/api/admin/overview", handler: overviewGET },
  { name: "/api/admin/organizations", handler: orgsGET },
  { name: "/api/admin/revenue", handler: revenueGET },
  { name: "/api/admin/ai-usage", handler: aiUsageGET },
  { name: "/api/admin/gemini", handler: geminiGET },
  { name: "/api/admin/chatbots", handler: chatbotsGET },
  { name: "/api/admin/agents", handler: agentsGET },
  { name: "/api/admin/workflows", handler: workflowsGET },
  { name: "/api/admin/storage", handler: storageGET },
  { name: "/api/admin/security", handler: securityGET },
  { name: "/api/admin/settings", handler: settingsGET },
  { name: "/api/admin/logs", handler: logsGET },
];

function makePatchRequest() {
  return new Request("http://localhost:3000/api/admin/chatbots", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: "00000000-0000-4000-8000-000000000000", is_active: false }),
  });
}

function makeGrantRequest() {
  return new Request("http://localhost:3000/api/admin/admins", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "user@example.com", role: "super_admin" }),
  });
}

function makeManageAdminRequest() {
  return new Request("http://localhost:3000/api/admin/admins", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId: "target-id", role: "user" }),
  });
}

describe("Super Admin RBAC & Authorization", () => {
  it("enforces strict role hierarchy and suspension checks in checkRoleAccess", () => {
    expect(isAdminRole("user")).toBe(false);
    expect(isAdminRole("admin")).toBe(true);
    expect(isAdminRole("super_admin")).toBe(true);
    expect(isSuperAdminRole("admin")).toBe(false);
    expect(isSuperAdminRole("super_admin")).toBe(true);

    expect(checkRoleAccess(null, "admin")).toMatchObject({ allowed: false, status: 401 });
    expect(checkRoleAccess({ role: "user", is_suspended: false }, "admin")).toMatchObject({
      allowed: false,
      status: 403,
    });
    expect(checkRoleAccess({ role: "user", is_suspended: false }, "super_admin")).toMatchObject({
      allowed: false,
      status: 403,
    });
    expect(checkRoleAccess({ role: "admin", is_suspended: false }, "admin")).toMatchObject({
      allowed: true,
      status: 200,
    });
    expect(checkRoleAccess({ role: "admin", is_suspended: false }, "super_admin")).toMatchObject({
      allowed: false,
      status: 403,
    });
    expect(checkRoleAccess({ role: "user", is_suspended: true }, "user")).toMatchObject({
      allowed: false,
      status: 403,
    });
    expect(checkRoleAccess({ role: "admin", is_suspended: true }, "admin")).toMatchObject({
      allowed: false,
      status: 403,
    });
    expect(
      checkRoleAccess({ role: "super_admin", is_suspended: true }, "super_admin")
    ).toMatchObject({
      allowed: false,
      status: 403,
    });
    expect(
      checkRoleAccess({ role: "super_admin", is_suspended: false }, "admin")
    ).toMatchObject({
      allowed: true,
      status: 200,
    });
    expect(
      checkRoleAccess({ role: "super_admin", is_suspended: false }, "super_admin")
    ).toMatchObject({
      allowed: true,
      status: 200,
    });
  });

  it("fails closed with 503 on every admin route when Neon env vars are missing", async () => {
    const origDb = process.env.DATABASE_URL;
    const origAuth = process.env.NEON_AUTH_BASE_URL;
    const origSecret = process.env.NEON_AUTH_COOKIE_SECRET;
    delete process.env.DATABASE_URL;
    delete process.env.NEON_AUTH_BASE_URL;
    delete process.env.NEON_AUTH_COOKIE_SECRET;

    try {
      for (const route of ADMIN_GET_ROUTES) {
        const res = await route.handler();
        expect(res.status, `${route.name} should return 503`).toBe(503);
      }
      expect((await chatbotsPATCH(makePatchRequest())).status).toBe(503);
      expect((await adminsPOST(makeGrantRequest())).status).toBe(503);
      expect((await adminsPATCH(makeManageAdminRequest())).status).toBe(503);
    } finally {
      if (origDb !== undefined) process.env.DATABASE_URL = origDb;
      if (origAuth !== undefined) process.env.NEON_AUTH_BASE_URL = origAuth;
      if (origSecret !== undefined) process.env.NEON_AUTH_COOKIE_SECRET = origSecret;
    }
  });

  it("rejects unauthenticated requests with 401 on every admin route when Neon is configured", async () => {
    const origDb = process.env.DATABASE_URL;
    const origAuth = process.env.NEON_AUTH_BASE_URL;
    const origSecret = process.env.NEON_AUTH_COOKIE_SECRET;
    process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/testdb";
    process.env.NEON_AUTH_BASE_URL = "https://auth.example.invalid/neondb/auth";
    process.env.NEON_AUTH_COOKIE_SECRET = "test-cookie-secret-minimum-32-characters-long";

    try {
      for (const route of ADMIN_GET_ROUTES) {
        const res = await route.handler();
        expect(res.status, `${route.name} should return 401`).toBe(401);
        const text = await res.text();
        expect(text).not.toContain("test-cookie-secret-minimum-32-characters-long");
        expect(text).not.toContain("postgresql://user:pass");
      }
      expect((await chatbotsPATCH(makePatchRequest())).status).toBe(401);
      expect((await adminsPOST(makeGrantRequest())).status).toBe(401);
      expect((await adminsPATCH(makeManageAdminRequest())).status).toBe(401);
    } finally {
      if (origDb === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = origDb;
      if (origAuth === undefined) delete process.env.NEON_AUTH_BASE_URL;
      else process.env.NEON_AUTH_BASE_URL = origAuth;
      if (origSecret === undefined) delete process.env.NEON_AUTH_COOKIE_SECRET;
      else process.env.NEON_AUTH_COOKIE_SECRET = origSecret;
    }
  });

  it("never exposes secret env values in admin gemini, security, or settings route handlers", () => {
    const files = [
      "src/app/api/admin/gemini/route.ts",
      "src/app/api/admin/security/route.ts",
      "src/app/api/admin/settings/route.ts",
    ];
    for (const rel of files) {
      const src = readFileSync(path.resolve(process.cwd(), rel), "utf8");
      expect(src, `${rel} must call requireAdmin()`).toContain("requireAdmin()");
      expect(src).not.toContain("process.env.GEMINI_API_KEY");
      expect(src).not.toContain("process.env.DATABASE_URL");
      expect(src).not.toContain("process.env.AWS_SECRET_ACCESS_KEY");
      expect(src).not.toContain("process.env.AWS_ACCESS_KEY_ID");
      // Secret env vars may only appear inside Boolean(...) readiness checks, never returned directly.
      const strippedBooleanChecks = src.replace(/Boolean\([^)]+\)/g, "Boolean(CHECK)");
      expect(strippedBooleanChecks).not.toContain("NEON_AUTH_COOKIE_SECRET");
      expect(strippedBooleanChecks).not.toContain("RATE_LIMIT_SALT");
      expect(strippedBooleanChecks).not.toContain("STRIPE_WEBHOOK_SECRET");
      expect(strippedBooleanChecks).not.toContain("RAZORPAY_WEBHOOK_SECRET");
    }
  });

  it("contains zero hardcoded admin credentials in login or bootstrap script", () => {
    const loginSrc = readFileSync(
      path.resolve(process.cwd(), "src/app/admin/login/page.tsx"),
      "utf8"
    );
    const scriptSrc = readFileSync(
      path.resolve(process.cwd(), "scripts/grant-super-admin.mjs"),
      "utf8"
    );
    expect(loginSrc).not.toMatch(/password\s*===|admin123|defaultPassword/i);
    expect(loginSrc).toContain("/api/admin/session");
    expect(scriptSrc).not.toMatch(/admin123|defaultPassword|passwordHash|password\s*[:=]/i);
    expect(scriptSrc).toContain("admin_logs");
  });
});
