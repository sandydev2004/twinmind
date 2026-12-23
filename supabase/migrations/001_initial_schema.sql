-- =============================================================================
-- TwinMind AI - Initial Supabase PostgreSQL + pgvector Schema
-- Run in Supabase SQL Editor or via `supabase db push`
-- =============================================================================

-- Required extensions
create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- Helper: auto-update updated_at columns
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. profiles
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  business_name text,
  business_type text,
  website_url text,
  role text not null default 'user' check (role in ('user', 'admin')),
  is_suspended boolean not null default false,
  onboarding_completed boolean not null default false,
  retention_days integer not null default 90 check (retention_days between 7 and 3650),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_email on public.profiles(email);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Helper: server-side admin check (never trusts JWT metadata or frontend values)
create or replace function public.is_admin(check_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = check_user_id
      and role = 'admin'
      and is_suspended = false
  );
$$;

-- Prevent users from escalating their own role or unsuspending themselves
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin(auth.uid()) then
    new.role = old.role;
    new.is_suspended = old.is_suspended;
  end if;
  return new;
end;
$$;

create trigger trg_profiles_protect_privileges
  before update on public.profiles
  for each row execute function public.protect_profile_privileges();

-- -----------------------------------------------------------------------------
-- 2. websites
-- -----------------------------------------------------------------------------
create table if not exists public.websites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  url text not null,
  normalized_origin text not null,
  hostname text not null,
  display_name text not null,
  verification_token text not null unique,
  verification_method text check (verification_method in ('dns_txt', 'meta_tag', 'well_known')),
  verified_at timestamptz,
  scan_status text not null default 'pending' check (
    scan_status in (
      'pending',
      'initializing',
      'discovering',
      'extracting',
      'processing',
      'embedding',
      'indexing',
      'completed',
      'failed'
    )
  ),
  scan_progress integer not null default 0 check (scan_progress between 0 and 100),
  scan_error text,
  pages_discovered integer not null default 0,
  pages_scanned integer not null default 0,
  pages_failed integer not null default 0,
  last_scan_at timestamptz,
  rescan_schedule text not null default 'manual' check (rescan_schedule in ('manual', 'daily', 'weekly', 'monthly')),
  next_scan_at timestamptz,
  max_pages integer not null default 25 check (max_pages between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, normalized_origin)
);

create index if not exists idx_websites_owner on public.websites(owner_id);
create index if not exists idx_websites_next_scan on public.websites(next_scan_at) where rescan_schedule <> 'manual';
create index if not exists idx_websites_status on public.websites(scan_status);

create trigger trg_websites_updated_at
  before update on public.websites
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. website_pages
-- -----------------------------------------------------------------------------
create table if not exists public.website_pages (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  url text not null,
  title text,
  content_hash text,
  char_count integer not null default 0,
  chunk_count integer not null default 0,
  http_status integer,
  status text not null default 'discovered' check (status in ('discovered', 'scanned', 'failed', 'skipped')),
  error_message text,
  last_crawled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (website_id, url)
);

create index if not exists idx_website_pages_website on public.website_pages(website_id);
create index if not exists idx_website_pages_owner on public.website_pages(owner_id);

create trigger trg_website_pages_updated_at
  before update on public.website_pages
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. knowledge_chunks (pgvector embeddings)
-- Uses 768 dimensions to match Gemini text-embedding-004 / gemini-embedding-001 (outputDimensionality=768)
-- -----------------------------------------------------------------------------
create table if not exists public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  page_id uuid references public.website_pages(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  chunk_index integer not null default 0,
  content text not null,
  token_count integer not null default 0,
  source_url text not null,
  source_title text,
  metadata jsonb not null default '{}'::jsonb,
  embedding vector(768),
  created_at timestamptz not null default now()
);

create index if not exists idx_knowledge_chunks_website on public.knowledge_chunks(website_id);
create index if not exists idx_knowledge_chunks_owner on public.knowledge_chunks(owner_id);
create index if not exists idx_knowledge_chunks_embedding_hnsw
  on public.knowledge_chunks
  using hnsw (embedding vector_cosine_ops);

-- -----------------------------------------------------------------------------
-- 5. chatbots
-- -----------------------------------------------------------------------------
create table if not exists public.chatbots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  website_id uuid not null references public.websites(id) on delete cascade,
  public_bot_id text not null unique,
  name text not null,
  business_name text not null,
  welcome_message text not null default 'Hi! Ask me anything about our business.',
  primary_color text not null default '#2563eb' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  icon text not null default 'sparkles',
  position text not null default 'bottom-right' check (position in ('bottom-right', 'bottom-left')),
  language text not null default 'auto' check (language in ('auto', 'en', 'hi')),
  tone text not null default 'professional' check (tone in ('professional', 'friendly', 'concise', 'technical')),
  suggested_questions text[] not null default '{}',
  human_support_contact text,
  lead_capture_enabled boolean not null default true,
  consent_text text not null default 'I agree to share my contact details so this business can respond to my enquiry.',
  allowed_origins text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_chatbots_owner on public.chatbots(owner_id);
create index if not exists idx_chatbots_website on public.chatbots(website_id);
create index if not exists idx_chatbots_public_id on public.chatbots(public_bot_id);

create trigger trg_chatbots_updated_at
  before update on public.chatbots
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. conversations
-- -----------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  website_id uuid not null references public.websites(id) on delete cascade,
  chatbot_id uuid not null references public.chatbots(id) on delete cascade,
  visitor_session_id text not null,
  title text,
  language text not null default 'en',
  message_count integer not null default 0,
  has_unanswered boolean not null default false,
  lead_captured boolean not null default false,
  started_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_conversations_owner_last on public.conversations(owner_id, last_message_at desc);
create index if not exists idx_conversations_chatbot on public.conversations(chatbot_id, visitor_session_id);
create index if not exists idx_conversations_unanswered on public.conversations(owner_id, has_unanswered) where has_unanswered = true;

-- -----------------------------------------------------------------------------
-- 7. messages
-- -----------------------------------------------------------------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  is_unanswered boolean not null default false,
  confidence real,
  latency_ms integer,
  token_usage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation_created on public.messages(conversation_id, created_at asc);
create index if not exists idx_messages_owner_created on public.messages(owner_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 8. leads
-- -----------------------------------------------------------------------------
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  website_id uuid not null references public.websites(id) on delete cascade,
  chatbot_id uuid not null references public.chatbots(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  name text not null,
  email text not null,
  phone text,
  enquiry text not null,
  consent_given boolean not null default false check (consent_given = true),
  consent_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'contacted', 'archived')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_leads_owner_created on public.leads(owner_id, created_at desc);
create index if not exists idx_leads_status on public.leads(owner_id, status);

create trigger trg_leads_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 9. subscriptions
-- -----------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro', 'business')),
  status text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'canceled', 'incomplete')),
  provider text not null default 'none' check (provider in ('none', 'stripe', 'razorpay')),
  provider_customer_id text,
  provider_subscription_id text,
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  billing_history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subscriptions_plan_status on public.subscriptions(plan, status);

create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 10. usage_logs
-- -----------------------------------------------------------------------------
create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  website_id uuid references public.websites(id) on delete set null,
  chatbot_id uuid references public.chatbots(id) on delete set null,
  event_type text not null check (event_type in ('ai_message', 'scan_page', 'embedding', 'insight_report')),
  quantity integer not null default 1 check (quantity > 0),
  period_ym text not null default to_char(now(), 'YYYY-MM'),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_usage_logs_user_period on public.usage_logs(user_id, period_ym, event_type);

-- -----------------------------------------------------------------------------
-- 11. integrations
-- -----------------------------------------------------------------------------
create table if not exists public.integrations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  website_id uuid references public.websites(id) on delete cascade,
  provider text not null,
  name text not null,
  config jsonb not null default '{}'::jsonb,
  status text not null default 'inactive' check (status in ('active', 'inactive', 'error', 'pending')),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_integrations_owner on public.integrations(owner_id);

create trigger trg_integrations_updated_at
  before update on public.integrations
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 12. admin_logs
-- -----------------------------------------------------------------------------
create table if not exists public.admin_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  severity text not null default 'info' check (severity in ('info', 'warning', 'error', 'critical')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_logs_created on public.admin_logs(created_at desc);
create index if not exists idx_admin_logs_severity on public.admin_logs(severity);

-- -----------------------------------------------------------------------------
-- Support table: abuse_reports (used by Admin Abuse Reports & user reporting)
-- -----------------------------------------------------------------------------
create table if not exists public.abuse_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  website_id uuid references public.websites(id) on delete set null,
  target_url text,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open', 'investigating', 'resolved', 'dismissed')),
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_abuse_reports_status on public.abuse_reports(status, created_at desc);

-- -----------------------------------------------------------------------------
-- Support table: ai_insights (persisted AI business insights reports)
-- -----------------------------------------------------------------------------
create table if not exists public.ai_insights (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  website_id uuid references public.websites(id) on delete cascade,
  period_start timestamptz not null,
  period_end timestamptz not null,
  conversation_count integer not null default 0,
  summary jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_insights_owner_created on public.ai_insights(owner_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Auth Trigger: auto-create profile + free subscription on user signup
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1)),
    'user'
  )
  on conflict (id) do nothing;

  insert into public.subscriptions (user_id, plan, status, provider)
  values (new.id, 'free', 'active', 'none')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Semantic Vector Search RPC (strictly scoped by website_id)
-- -----------------------------------------------------------------------------
create or replace function public.match_knowledge_chunks(
  query_embedding vector(768),
  target_website_id uuid,
  match_threshold float default 0.35,
  match_count int default 6
)
returns table (
  id uuid,
  website_id uuid,
  page_id uuid,
  content text,
  source_url text,
  source_title text,
  metadata jsonb,
  similarity float
)
language sql
stable
as $$
  select
    kc.id,
    kc.website_id,
    kc.page_id,
    kc.content,
    kc.source_url,
    kc.source_title,
    kc.metadata,
    1 - (kc.embedding <=> query_embedding) as similarity
  from public.knowledge_chunks kc
  where kc.website_id = target_website_id
    and kc.embedding is not null
    and 1 - (kc.embedding <=> query_embedding) >= match_threshold
  order by kc.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 20);
$$;

-- -----------------------------------------------------------------------------
-- Row Level Security (RLS) - Enabled on ALL sensitive tables
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.websites enable row level security;
alter table public.website_pages enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.chatbots enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.leads enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_logs enable row level security;
alter table public.integrations enable row level security;
alter table public.admin_logs enable row level security;
alter table public.abuse_reports enable row level security;
alter table public.ai_insights enable row level security;

-- profiles
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profiles_update_own_or_admin" on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- websites
create policy "websites_select_own_or_admin" on public.websites
  for select using (owner_id = auth.uid() or public.is_admin());
create policy "websites_insert_own" on public.websites
  for insert with check (owner_id = auth.uid());
create policy "websites_update_own_or_admin" on public.websites
  for update using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());
create policy "websites_delete_own_or_admin" on public.websites
  for delete using (owner_id = auth.uid() or public.is_admin());

-- website_pages
create policy "website_pages_select_own_or_admin" on public.website_pages
  for select using (owner_id = auth.uid() or public.is_admin());
create policy "website_pages_insert_own" on public.website_pages
  for insert with check (owner_id = auth.uid());
create policy "website_pages_update_own_or_admin" on public.website_pages
  for update using (owner_id = auth.uid() or public.is_admin());
create policy "website_pages_delete_own_or_admin" on public.website_pages
  for delete using (owner_id = auth.uid() or public.is_admin());

-- knowledge_chunks
create policy "knowledge_chunks_select_own_or_admin" on public.knowledge_chunks
  for select using (owner_id = auth.uid() or public.is_admin());
create policy "knowledge_chunks_insert_own" on public.knowledge_chunks
  for insert with check (owner_id = auth.uid());
create policy "knowledge_chunks_delete_own_or_admin" on public.knowledge_chunks
  for delete using (owner_id = auth.uid() or public.is_admin());

-- chatbots
create policy "chatbots_select_own_or_admin" on public.chatbots
  for select using (owner_id = auth.uid() or public.is_admin());
create policy "chatbots_insert_own" on public.chatbots
  for insert with check (owner_id = auth.uid());
create policy "chatbots_update_own_or_admin" on public.chatbots
  for update using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());
create policy "chatbots_delete_own_or_admin" on public.chatbots
  for delete using (owner_id = auth.uid() or public.is_admin());

-- conversations
create policy "conversations_select_own_or_admin" on public.conversations
  for select using (owner_id = auth.uid() or public.is_admin());
create policy "conversations_delete_own_or_admin" on public.conversations
  for delete using (owner_id = auth.uid() or public.is_admin());

-- messages
create policy "messages_select_own_or_admin" on public.messages
  for select using (owner_id = auth.uid() or public.is_admin());
create policy "messages_delete_own_or_admin" on public.messages
  for delete using (owner_id = auth.uid() or public.is_admin());

-- leads
create policy "leads_select_own_or_admin" on public.leads
  for select using (owner_id = auth.uid() or public.is_admin());
create policy "leads_update_own_or_admin" on public.leads
  for update using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());
create policy "leads_delete_own_or_admin" on public.leads
  for delete using (owner_id = auth.uid() or public.is_admin());

-- subscriptions (writes happen exclusively via server service role after webhook/auth verification)
create policy "subscriptions_select_own_or_admin" on public.subscriptions
  for select using (user_id = auth.uid() or public.is_admin());
create policy "subscriptions_admin_update" on public.subscriptions
  for update using (public.is_admin());

-- usage_logs
create policy "usage_logs_select_own_or_admin" on public.usage_logs
  for select using (user_id = auth.uid() or public.is_admin());

-- integrations
create policy "integrations_select_own_or_admin" on public.integrations
  for select using (owner_id = auth.uid() or public.is_admin());
create policy "integrations_insert_own" on public.integrations
  for insert with check (owner_id = auth.uid());
create policy "integrations_update_own_or_admin" on public.integrations
  for update using (owner_id = auth.uid() or public.is_admin());
create policy "integrations_delete_own_or_admin" on public.integrations
  for delete using (owner_id = auth.uid() or public.is_admin());

-- admin_logs (admin only)
create policy "admin_logs_admin_select" on public.admin_logs
  for select using (public.is_admin());
create policy "admin_logs_admin_insert" on public.admin_logs
  for insert with check (public.is_admin());

-- abuse_reports
create policy "abuse_reports_insert_auth" on public.abuse_reports
  for insert with check (auth.uid() is not null and (reporter_id is null or reporter_id = auth.uid()));
create policy "abuse_reports_select_own_or_admin" on public.abuse_reports
  for select using (reporter_id = auth.uid() or public.is_admin());
create policy "abuse_reports_admin_update" on public.abuse_reports
  for update using (public.is_admin());

-- ai_insights
create policy "ai_insights_select_own_or_admin" on public.ai_insights
  for select using (owner_id = auth.uid() or public.is_admin());
create policy "ai_insights_delete_own_or_admin" on public.ai_insights
  for delete using (owner_id = auth.uid() or public.is_admin());

-- -----------------------------------------------------------------------------
-- Storage bucket (for optional chatbot logos/avatars)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chatbot-assets',
  'chatbot-assets',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do nothing;

create policy "chatbot_assets_public_read" on storage.objects
  for select using (bucket_id = 'chatbot-assets');

create policy "chatbot_assets_owner_insert" on storage.objects
  for insert with check (
    bucket_id = 'chatbot-assets'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "chatbot_assets_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'chatbot-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
