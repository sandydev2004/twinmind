/**
 * Spawns `next start -p 3100`, probes live endpoints, verifies security headers & auth guards,
 * tests live Gemini demo & Neon Auth proxy, and terminates the server cleanly.
 * Never prints secret values.
 */
import { spawn } from "child_process";

const PORT = 3100;
const BASE = `http://127.0.0.1:${PORT}`;

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env },
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;

function check(label, ok, detail) {
  if (!ok) failed += 1;
  console.log(`[${ok ? "PASS" : "FAIL"}] ${label}: ${detail}`);
}

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.status === 200) return true;
    } catch {
      // still starting
    }
    await sleep(500);
  }
  return false;
}

try {
  const ready = await waitForServer();
  if (!ready) throw new Error("Production server did not become ready in 20s.");

  // 1. Health & headers
  const hRes = await fetch(`${BASE}/api/health`);
  const hJson = await hRes.json();
  check("GET /api/health", hRes.status === 200 && hJson.status === "operational", `status=${hJson.status}, neonDB=${hJson.integrations?.neonDatabase}, neonAuth=${hJson.integrations?.neonAuth}, gemini=${hJson.integrations?.gemini}, storage=${hJson.integrations?.neonStorage}`);
  check(
    "Security Headers",
    Boolean(hRes.headers.get("x-content-type-options") === "nosniff" && hRes.headers.get("content-security-policy") && hRes.headers.get("x-frame-options")),
    `xcto=${hRes.headers.get("x-content-type-options")}, xfo=${hRes.headers.get("x-frame-options")}, csp=${Boolean(hRes.headers.get("content-security-policy"))}`
  );

  // 2. Public pages render 200 (including separate /admin/login portal)
  for (const p of ["/", "/login", "/signup", "/forgot-password", "/privacy", "/terms", "/admin/login"]) {
    const r = await fetch(`${BASE}${p}`);
    check(`Page ${p}`, r.status === 200, `HTTP ${r.status}`);
  }

  // 3. Protected pages redirect properly (never leak dashboard/admin HTML)
  {
    const r = await fetch(`${BASE}/dashboard`, { redirect: "manual" });
    const loc = r.headers.get("location") || "";
    check("Auth Redirect /dashboard", [302, 307, 308].includes(r.status) && loc.includes("/login"), `HTTP ${r.status} -> ${loc}`);
  }
  for (const p of [
    "/admin",
    "/admin/admins",
    "/admin/organizations",
    "/admin/revenue",
    "/admin/security",
    "/admin/settings",
  ]) {
    const r = await fetch(`${BASE}${p}`, { redirect: "manual" });
    const loc = r.headers.get("location") || "";
    check(`Admin Redirect ${p}`, [302, 307, 308].includes(r.status) && loc.includes("/admin/login"), `HTTP ${r.status} -> ${loc}`);
  }

  // 4. Protected API routes enforce 401 when unauthenticated
  for (const api of [
    "/api/twins",
    "/api/agents",
    "/api/organizations",
    "/api/workflows",
    "/api/dashboard/overview",
    "/api/admin/session",
    "/api/admin/admins",
    "/api/admin/overview",
    "/api/admin/organizations",
    "/api/admin/revenue",
    "/api/admin/ai-usage",
    "/api/admin/gemini",
    "/api/admin/chatbots",
    "/api/admin/agents",
    "/api/admin/workflows",
    "/api/admin/storage",
    "/api/admin/security",
    "/api/admin/settings",
    "/api/admin/logs",
    "/api/leads",
    "/api/notifications",
  ]) {
    const r = await fetch(`${BASE}${api}`);
    check(`API Guard GET ${api}`, r.status === 401, `HTTP ${r.status}`);
  }

  // 5. Unauthenticated mutating requests reject with 401
  for (const api of ["/api/chat/stream", "/api/storage/presign", "/api/twins"]) {
    const r = await fetch(`${BASE}${api}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "hi" }),
    });
    check(`API Guard POST ${api}`, r.status === 401, `HTTP ${r.status}`);
  }
  const adminPatchRes = await fetch(`${BASE}/api/admin/chatbots`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: "00000000-0000-4000-8000-000000000000", is_active: false }),
  });
  check("API Guard PATCH /api/admin/chatbots", adminPatchRes.status === 401, `HTTP ${adminPatchRes.status}`);
  const adminGrantRes = await fetch(`${BASE}/api/admin/admins`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "attacker@example.com", role: "super_admin" }),
  });
  check("API Guard POST /api/admin/admins", adminGrantRes.status === 401, `HTTP ${adminGrantRes.status}`);
  const adminDemoteRes = await fetch(`${BASE}/api/admin/admins`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId: "any", role: "user" }),
  });
  check("API Guard PATCH /api/admin/admins", adminDemoteRes.status === 401, `HTTP ${adminDemoteRes.status}`);

  // 6. Live Neon Managed Better Auth proxy endpoint
  const authRes = await fetch(`${BASE}/api/auth/get-session`);
  check("Live Auth Proxy GET /api/auth/get-session", authRes.status === 200, `HTTP ${authRes.status}`);

  // 7. Live Gemini RAG Demo endpoint
  const demoRes = await fetch(`${BASE}/api/demo/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "What plans does TwinMind AI offer?" }),
  });
  const demoJson = await demoRes.json().catch(() => ({}));
  check(
    "Live Gemini Demo POST /api/demo/chat",
    demoRes.status === 200 && Boolean(demoJson.answer),
    `HTTP ${demoRes.status}, chars=${String(demoJson.answer || "").length}, sources=${(demoJson.sources || []).length}`
  );
} finally {
  server.kill("SIGTERM");
  await sleep(400);
}

console.log(`\n=== HTTP PROBE RESULT: ${failed === 0 ? "ALL PASSED" : `${failed} FAILED`} ===`);
process.exit(failed > 0 ? 1 : 0);
