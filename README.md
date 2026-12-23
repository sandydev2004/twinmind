# TwinMind AI

**Every Website Deserves Its Own AI Brain.**

TwinMind AI is a full-stack AI SaaS platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase (Auth, PostgreSQL, pgvector, Storage, RLS)**, and **Google Gemini API**. It lets businesses verify domain ownership, crawl authorized public website content safely, build a semantic vector knowledge base, deploy an embeddable Shadow-DOM chatbot widget, capture consent-first leads, analyze real conversations, and manage subscriptions.

---

## Key Features

- **Premium SaaS Landing Page**: Sticky navigation, hero, URL analyzer input, 4-step workflow, features, live Gemini demo endpoint (honest `503` if unconfigured — never simulates AI), analytics preview, Free/Pro/Business pricing, clearly marked sample testimonials, FAQ, and footer.
- **Complete Authentication & RBAC**: Signup (with password strength + terms), login, email verification, forgot/reset password, optional Google OAuth, onboarding wizard, server-side session checks, `user` and `admin` roles protected via Supabase RLS & PostgreSQL privilege trigger.
- **SSRF-Safe Website Scanner Engine**:
  - Domain ownership verification (`dns_txt`, `meta_tag`, or `/.well-known/twinmind-verification.txt`) required before full crawling.
  - Blocks `localhost`, RFC1918 private ranges, loopback, link-local, CGNAT, IPv4-mapped IPv6, and cloud metadata endpoints (`169.254.169.254`, `fd00:ec2::254`, `metadata.google.internal`).
  - Manual redirect validation with DNS resolution checks on every hop and strict origin pinning.
  - Parses and honors `robots.txt` (`Allow`, `Disallow`, `Sitemap`, `Crawl-delay`).
  - Strips navigation/footer/script noise and repeated cross-page boilerplate, deduplicates via SHA-256 hash, chunks text with overlap, generates 768-dim Gemini embeddings, and stores vectors in pgvector.
  - Live scanning stages & progress (`initializing` → `discovering` → `extracting` → `processing` → `embedding` → `indexing` → `completed` / `failed`).
  - Manual rescan & Vercel Cron scheduled rescan endpoint (`/api/cron/rescan`).
- **Grounded Gemini RAG Engine**: Semantic cosine similarity search via `match_knowledge_chunks`, multi-turn conversation history, English & Hindi support, source citations, and explicit unanswered marking (`is_unanswered = true`) when context is insufficient.
- **AI Chatbot Builder & Self-Hosted Widget (`/public/widget.js`)**: Shadow-DOM CSS-isolated widget with smooth open/close, mobile layout, persistent session ID, typing indicators, clickable sources, suggested questions, consent-first lead capture, and platform install instructions (HTML, Next.js, WordPress, Shopify, Webflow).
- **Analytics & AI Business Insights**: Real database charts (Recharts), most frequent questions, unanswered questions queue, and Gemini-powered insights generated strictly from recorded conversations.
- **Lead Generation & Conversation Management**: Search, filter, transcript viewer, mark contacted, CSV export with formula-injection neutralization, retention settings, and delete controls.
- **Subscriptions & Billing (Test Mode Ready)**: Free, Pro, and Business plans enforced on the server (websites, chatbots, monthly AI messages, custom branding, auto-rescan) with Stripe & Razorpay checkout and HMAC-SHA256 verified webhook handlers.
- **Admin Dashboard (`/admin`)**: Server-role-protected overview, user suspension management, subscription overrides, abuse report queue, and immutable admin audit logs.

---

## Project Structure

```text
src/
  app/
    page.tsx                       # Landing page
    signup/ login/ forgot-password/ reset-password/ verify-email/ onboarding/
    auth/callback/route.ts         # Supabase PKCE / OAuth callback
    dashboard/                     # Overview, Websites, Knowledge, Chatbots, Analytics, Conversations, Leads, Integrations, Billing, Settings, Support
    admin/                         # Admin Overview, Users, Subscriptions, Abuse Reports, Logs
    api/                           # REST API routes (auth-guarded, zod-validated)
  components/
    ui/                            # Reusable Shadcn-style components
    landing/ dashboard/ admin/ auth/ brand/
  lib/
    ai/gemini.ts                   # @google/genai embeddings, RAG, insights
    billing/                       # Plan quotas + Stripe/Razorpay adapters
    rag/service.ts                 # Shared RAG chat pipeline + quota enforcement
    scanner/                       # robots.txt, chunker, verifier, crawler
    security/                      # SSRF guard, rate limiter, auth/role guards
    supabase/                      # Browser, server, admin, middleware clients
    validation/schemas.ts          # Zod validation schemas
public/widget.js                   # Self-hosted Shadow-DOM embeddable widget
supabase/migrations/001_initial_schema.sql
tests/                             # Vitest automated tests
```

---

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Supabase Database

1. Create a project at [Supabase](https://supabase.com).
2. Open **SQL Editor** and execute [supabase/migrations/001_initial_schema.sql](supabase/migrations/001_initial_schema.sql), followed by [supabase/migrations/002_workforce_schema.sql](supabase/migrations/002_workforce_schema.sql).
   - `001_initial_schema.sql` enables `pgcrypto` and `vector` (`pgvector`), creates the 14 core website/chatbot/billing tables, RLS policies, signup trigger, HNSW index, `match_knowledge_chunks` RPC, and `chatbot-assets` storage bucket.
   - `002_workforce_schema.sql` adds `organizations`, `organization_members`, `digital_twins`, `ai_agents`, `knowledge_sources`, `workflows`, `workflow_executions`, `notifications`, `audit_logs`, `usage_records`, `match_owner_knowledge_chunks`, lead scoring columns, message feedback, and 5-tier plan checks (`free`, `starter`, `pro`, `business`, `enterprise`).
3. To promote your first admin user, run in SQL Editor (replace the email):
   ```sql
   update public.profiles set role = 'admin' where email = 'you@yourdomain.com';
   ```

### 3. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

| Variable | Required | Scope | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Yes | Public | Canonical app URL for auth callbacks & widget snippet |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public | Supabase anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server only | Privileged server key for scans, widget, webhooks, cron, admin |
| `NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED` | No | Public | Set `true` after enabling Google provider in Supabase Auth |
| `GEMINI_API_KEY` | Yes (for AI) | Server only | Google Gemini API key from AI Studio |
| `GEMINI_CHAT_MODEL` | No | Server only | Defaults to `gemini-2.5-flash` |
| `GEMINI_EMBEDDING_MODEL` | No | Server only | Defaults to `text-embedding-004` |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PRO_PRICE_ID` / `STRIPE_BUSINESS_PRICE_ID` | Optional | Server only | Stripe test-mode billing |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` / `RAZORPAY_PRO_PLAN_ID` / `RAZORPAY_BUSINESS_PLAN_ID` | Optional | Server only | Razorpay test-mode billing |
| `CRON_SECRET` | Optional | Server only | Bearer token protecting `/api/cron/rescan` |
| `RATE_LIMIT_SALT` | Optional | Server only | Salt for hashing visitor IPs |

> **Honest Degradation:** If `SUPABASE_*`, `GEMINI_API_KEY`, `STRIPE_*`, or `RAZORPAY_*` keys are missing, endpoints return explicit `503` setup errors. The application never fakes AI responses, database statistics, or payment confirmations.

### 4. Run Locally

```bash
npm run dev
```

### 5. Run Verification & Tests

```bash
npm run typecheck
npm test
npm run build
```

---

## Deploying to Vercel

1. Push this repository to GitHub and import it in [Vercel](https://vercel.com).
2. Add all required environment variables from `.env.example` in **Project Settings → Environment Variables**.
3. Update Supabase Auth **Site URL** and **Redirect URLs** to include `https://your-domain.vercel.app/auth/callback`.
4. (Optional) Configure payment webhooks:
   - Stripe: `https://your-domain.vercel.app/api/billing/webhook/stripe`
   - Razorpay: `https://your-domain.vercel.app/api/billing/webhook/razorpay`
5. `vercel.json` configures the scheduled rescan cron (`/api/cron/rescan` every 6 hours). Set `CRON_SECRET` in Vercel environment variables.

---

## Current Operational Notes

- **Rate Limiter**: Uses an in-memory sliding-window limiter (`src/lib/security/rate-limit.ts`). For multi-instance horizontal scaling in production, swap its backing store for Upstash Redis or a Supabase RPC counter.
- **Background Scans**: Website scanning currently runs inside `/api/websites/[id]/scan` (`maxDuration = 60`). For very large sites (100+ pages), connect a durable background queue (e.g. Inngest, Trigger.dev, or QStash).
- **Live Credentials Required**: End-to-end Supabase Auth, pgvector similarity queries, Gemini embeddings/answers, and Stripe/Razorpay checkouts require real project keys in `.env.local`.
