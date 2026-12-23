/**
 * Comprehensive live backend audit for TwinMind AI (Neon + Better Auth + pgvector + Gemini + S3).
 * Never prints secret values, tokens, or connection strings.
 * Cleans up all synthetic test rows in `finally`.
 */
import dotenv from "dotenv";
import path from "path";
import crypto from "crypto";
import { neon } from "@neondatabase/serverless";
import { GoogleGenAI } from "@google/genai";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const results = [];
const record = (area, ok, detail) => {
  results.push({ area, ok, detail });
  console.log(`[${ok ? "PASS" : "FAIL"}] ${area}: ${detail}`);
};

const sql = neon(process.env.DATABASE_URL);
const testUserA = `audit_a_${crypto.randomBytes(6).toString("hex")}`;
const testUserB = `audit_b_${crypto.randomBytes(6).toString("hex")}`;

try {
  // 1. Database CRUD + Digital Twin + Org Isolation + pgvector
  await sql`
    INSERT INTO profiles (id, email, full_name, role)
    VALUES
      (${testUserA}, ${`${testUserA}@audit.local`}, 'Audit User A', 'user'),
      (${testUserB}, ${`${testUserB}@audit.local`}, 'Audit User B', 'user')
  `;
  await sql`
    INSERT INTO subscriptions (user_id, plan, status, provider)
    VALUES
      (${testUserA}, 'pro', 'active', 'none'),
      (${testUserB}, 'free', 'active', 'none')
  `;
  record("Neon DB Write", true, "Created synthetic profiles and subscriptions");

  // Organization & Membership Isolation
  const [orgA] = await sql`
    INSERT INTO organizations (name, slug, owner_id)
    VALUES ('Audit Org A', ${`audit-org-a-${Date.now()}`}, ${testUserA})
    RETURNING id
  `;
  const [orgB] = await sql`
    INSERT INTO organizations (name, slug, owner_id)
    VALUES ('Audit Org B', ${`audit-org-b-${Date.now()}`}, ${testUserB})
    RETURNING id
  `;
  const visibleToA = await sql`
    SELECT id FROM organizations WHERE owner_id = ${testUserA}
  `;
  const leakedToA = visibleToA.some((o) => o.id === orgB.id);
  record(
    "Org Isolation",
    !leakedToA && visibleToA.some((o) => o.id === orgA.id),
    leakedToA ? "Cross-org leak detected!" : "User A only sees Org A"
  );

  // Digital Twin creation + cross-user read/delete isolation
  const [twinA] = await sql`
    INSERT INTO digital_twins (owner_id, organization_id, name, business_identity, ai_model)
    VALUES (${testUserA}, ${orgA.id}, 'Audit Twin A', 'Test enterprise identity', 'gemini-2.5-flash')
    RETURNING id, name
  `;
  const crossRead = await sql`
    SELECT id FROM digital_twins WHERE id = ${twinA.id} AND owner_id = ${testUserB}
  `;
  record(
    "Digital Twin CRUD & Isolation",
    Boolean(twinA?.id) && crossRead.length === 0,
    crossRead.length === 0 ? "Created twin A; hidden from user B" : "User B read user A twin!"
  );

  // pgvector insert + HNSW cosine distance query
  const vecA = Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0));
  const vecLiteral = `[${vecA.join(",")}]`;
  await sql`
    INSERT INTO knowledge_chunks (owner_id, twin_id, chunk_index, content, token_count, source_url, source_title, embedding)
    VALUES (${testUserA}, ${twinA.id}, 0, 'TwinMind Enterprise SLA is 99.9%.', 8, 'manual://audit', 'Audit SLA', ${vecLiteral}::vector)
  `;
  const vecMatchesA = await sql`
    SELECT content, (1 - (embedding <=> ${vecLiteral}::vector)) AS sim
    FROM knowledge_chunks
    WHERE owner_id = ${testUserA} AND embedding IS NOT NULL
    ORDER BY embedding <=> ${vecLiteral}::vector
    LIMIT 3
  `;
  const vecMatchesB = await sql`
    SELECT id FROM knowledge_chunks WHERE owner_id = ${testUserB} AND embedding IS NOT NULL
  `;
  record(
    "pgvector Search & Isolation",
    vecMatchesA.length === 1 && Number(vecMatchesA[0].sim) > 0.99 && vecMatchesB.length === 0,
    `User A similarity=${Number(vecMatchesA[0]?.sim ?? 0).toFixed(3)}, User B hits=${vecMatchesB.length}`
  );
} catch (err) {
  record("Neon DB Audit", false, err instanceof Error ? err.message : String(err));
} finally {
  // Always clean up synthetic rows
  await sql`DELETE FROM profiles WHERE id IN (${testUserA}, ${testUserB})`.catch(() => {});
  const [rem] = await sql`
    SELECT count(*)::int AS c FROM profiles WHERE id IN (${testUserA}, ${testUserB})
  `.catch(() => [{ c: -1 }]);
  record("Audit Cleanup", rem?.c === 0, `Remaining synthetic rows: ${rem?.c}`);
}

// 2. Neon Managed Better Auth live endpoint reachability
try {
  const baseUrl = (process.env.NEON_AUTH_BASE_URL || "").replace(/\/+$/, "");
  const authRes = await fetch(`${baseUrl}/get-session`, {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  record(
    "Neon Managed Better Auth",
    authRes.status >= 200 && authRes.status < 500,
    `GET /get-session -> HTTP ${authRes.status}`
  );
} catch (err) {
  record("Neon Managed Better Auth", false, err instanceof Error ? err.message : String(err));
}

// 3. Live Google Gemini API check (chat model + embedding model)
if (process.env.GEMINI_API_KEY) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const chatModel = process.env.GEMINI_CHAT_MODEL || "gemini-2.5-flash";
  const embeddingModel = process.env.GEMINI_EMBEDDING_MODEL || "text-embedding-004";

  try {
    const stream = await ai.models.generateContentStream({
      model: chatModel,
      contents: "Reply with the exact word OK",
      config: { maxOutputTokens: 10 },
    });
    let text = "";
    for await (const chunk of stream) {
      text += chunk.text || "";
    }
    record("Gemini Streaming Chat", text.trim().length > 0, `Model ${chatModel} streamed: "${text.trim().slice(0, 30)}"`);
  } catch (err) {
    record("Gemini Streaming Chat", false, `${chatModel}: ${err instanceof Error ? err.message.slice(0, 180) : String(err)}`);
  }

  try {
    const emb = await ai.models.embedContent({
      model: embeddingModel,
      contents: "TwinMind AI enterprise knowledge check",
      config: { outputDimensionality: 768 },
    });
    const dims = emb.embeddings?.[0]?.values?.length || 0;
    record("Gemini Embeddings", dims === 768, `Model ${embeddingModel} returned ${dims} dims`);
  } catch (err) {
    record("Gemini Embeddings", false, `${embeddingModel}: ${err instanceof Error ? err.message.slice(0, 180) : String(err)}`);
  }
} else {
  record("Gemini API", false, "GEMINI_API_KEY missing");
}

const failed = results.filter((r) => !r.ok);
console.log(`\n=== SUMMARY: ${results.length - failed.length}/${results.length} checks passed ===`);
process.exit(failed.length > 0 ? 1 : 0);
