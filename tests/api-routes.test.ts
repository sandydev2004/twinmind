import { describe, it, expect } from "vitest";
import { GET as healthGET } from "@/app/api/health/route";
import { POST as demoPOST } from "@/app/api/demo/chat/route";
import { GET as cronGET } from "@/app/api/cron/rescan/route";
import { GET as adminOverviewGET } from "@/app/api/admin/overview/route";
import { GET as websitesGET } from "@/app/api/websites/route";
import { POST as widgetChatPOST } from "@/app/api/widget/[botId]/chat/route";

describe("API Route Security & Unconfigured-Env Honesty", () => {
  it("reports integration readiness without leaking secret values", async () => {
    const res = await healthGET();
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json).toHaveProperty("integrations");
    expect(JSON.stringify(json)).not.toContain("GEMINI_API_KEY");
    expect(JSON.stringify(json)).not.toContain("SERVICE_ROLE");
  });

  it("never simulates fake AI answers when GEMINI_API_KEY is missing", async () => {
    const orig = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const req = new Request("http://localhost:3000/api/demo/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "What are your pricing plans?" }),
      });
      const res = await demoPOST(req);
      expect(res.status).toBe(503);
      const json = await res.json();
      expect(json.code).toBe("GEMINI_NOT_CONFIGURED");
    } finally {
      if (orig !== undefined) process.env.GEMINI_API_KEY = orig;
    }
  });

  it("rejects unauthorized cron rescan triggers", async () => {
    const req = new Request("http://localhost:3000/api/cron/rescan", {
      method: "GET",
      headers: { authorization: "Bearer wrong-secret" },
    });
    const res = await cronGET(req);
    expect(res.status).toBe(401);
  });

  it("returns 503 (never silent bypass) on protected user & admin APIs when Neon is unconfigured", async () => {
    const origDb = process.env.DATABASE_URL;
    const origAuth = process.env.NEON_AUTH_BASE_URL;
    delete process.env.DATABASE_URL;
    delete process.env.NEON_AUTH_BASE_URL;
    try {
      const wRes = await websitesGET();
      expect(wRes.status).toBe(503);

      const aRes = await adminOverviewGET();
      expect(aRes.status).toBe(503);

      const botRes = await widgetChatPOST(
        new Request("http://localhost:3000/api/widget/tm_bot_test/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: "tm_12345678", message: "Hello" }),
        }),
        { params: Promise.resolve({ botId: "tm_bot_test" }) }
      );
      expect(botRes.status).toBe(503);
    } finally {
      if (origDb !== undefined) process.env.DATABASE_URL = origDb;
      if (origAuth !== undefined) process.env.NEON_AUTH_BASE_URL = origAuth;
    }
  });
});
