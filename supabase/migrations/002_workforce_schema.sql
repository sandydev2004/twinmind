-- =============================================================================
-- TwinMind AI - Migration 002: Enterprise AI Workforce & Automation Schema
-- Additive migration. Preserves all tables and policies from 001_initial_schema.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. organizations
-- -----------------------------------------------------------------------------
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  logo_url text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_organizations_owner on public.organizations(owner_id);

create trigger trg_organizations_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. organization_members
-- -----------------------------------------------------------------------------
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  invited_email text,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  status text not null default 'active' check (status in ('active', 'invited', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index if not exists idx_org_members_org on public.organization_members(organization_id);
create index if not exists idx_org_members_user on public.organization_members(user_id);

create trigger trg_org_members_updated_at
  before update on public.organization_members
  for each row execute function public.set_updated_at();

-- Helper: check org membership safely (no recursion)
create or replace function public.is_org_member(target_org_id uuid, check_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organizations o
    where o.id = target_org_id and o.owner_id = check_user_id
  ) or exists (
    select 1 from public.organization_members m
    where m.organization_id = target_org_id
      and m.user_id = check_user_id
      and m.status = 'active'
  );
$$;

create or replace function public.is_org_admin(target_org_id uuid, check_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organizations o
    where o.id = target_org_id and o.owner_id = check_user_id
  ) or exists (
    select 1 from public.organization_members m
    where m.organization_id = target_org_id
      and m.user_id = check_user_id
      and m.status = 'active'
      and m.role in ('owner', 'admin')
  );
$$;

-- -----------------------------------------------------------------------------
-- 3. digital_twins
-- -----------------------------------------------------------------------------
create table if not exists public.digital_twins (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  name text not null,
  avatar_url text,
  business_identity text not null default '',
  personality text not null default 'Professional, empathetic, and accurate',
  instructions text not null default '',
  response_style text not null default 'professional' check (response_style in ('professional', 'friendly', 'concise', 'technical', 'persuasive')),
  language_preference text not null default 'auto' check (language_preference in ('auto', 'en', 'hi')),
  greeting text not null default 'Hello! I am your AI Digital Twin. How can I help you today?',
  response_boundaries text not null default 'Answer strictly from connected business knowledge. Never fabricate pricing, policies, or legal advice.',
  ai_provider text not null default 'gemini' check (ai_provider in ('gemini')),
  ai_model text not null default 'gemini-2.5-flash',
  temperature real not null default 0.3 check (temperature >= 0 and temperature <= 1),
  website_ids uuid[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_digital_twins_owner on public.digital_twins(owner_id);
create index if not exists idx_digital_twins_org on public.digital_twins(organization_id);

create trigger trg_digital_twins_updated_at
  before update on public.digital_twins
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. ai_agents (Specialized Workforce Agents)
-- -----------------------------------------------------------------------------
create table if not exists public.ai_agents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  twin_id uuid references public.digital_twins(id) on delete set null,
  agent_type text not null check (agent_type in ('support', 'sales', 'research', 'marketing', 'analyst', 'document', 'workflow')),
  name text not null,
  description text not null default '',
  system_prompt text not null default '',
  permissions text[] not null default array['knowledge:read']::text[],
  requires_approval_for_external boolean not null default true,
  is_enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_agents_owner on public.ai_agents(owner_id);
create index if not exists idx_ai_agents_type on public.ai_agents(owner_id, agent_type);

create trigger trg_ai_agents_updated_at
  before update on public.ai_agents
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. knowledge_sources (Unified Documents, FAQs, Catalogues, Manual, Websites)
-- -----------------------------------------------------------------------------
create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  twin_id uuid references public.digital_twins(id) on delete set null,
  website_id uuid references public.websites(id) on delete set null,
  folder text not null default 'General',
  source_type text not null check (source_type in ('website', 'pdf', 'docx', 'txt', 'faq', 'catalogue', 'business_info', 'manual')),
  title text not null,
  source_uri text,
  file_size_bytes integer,
  mime_type text,
  raw_content text,
  content_hash text,
  chunk_count integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'processing', 'indexed', 'failed')),
  error_message text,
  last_synced_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_knowledge_sources_owner on public.knowledge_sources(owner_id, folder);
create index if not exists idx_knowledge_sources_twin on public.knowledge_sources(twin_id);
create index if not exists idx_knowledge_sources_status on public.knowledge_sources(owner_id, status);

create trigger trg_knowledge_sources_updated_at
  before update on public.knowledge_sources
  for each row execute function public.set_updated_at();

-- Allow knowledge_chunks to link to knowledge_sources and digital_twins directly
-- (keeping website_id nullable for standalone document/FAQ/manual knowledge)
alter table public.knowledge_chunks alter column website_id drop not null;
alter table public.knowledge_chunks add column if not exists source_id uuid references public.knowledge_sources(id) on delete cascade;
alter table public.knowledge_chunks add column if not exists twin_id uuid references public.digital_twins(id) on delete set null;
create index if not exists idx_knowledge_chunks_source on public.knowledge_chunks(source_id);
create index if not exists idx_knowledge_chunks_twin on public.knowledge_chunks(twin_id);

-- Semantic search RPC across a user's twin + optional websites (strictly scoped by owner_id)
create or replace function public.match_owner_knowledge_chunks(
  query_embedding vector(768),
  target_owner_id uuid,
  target_twin_id uuid default null,
  target_website_ids uuid[] default null,
  match_threshold float default 0.3,
  match_count int default 6
)
returns table (
  id uuid,
  website_id uuid,
  source_id uuid,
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
    kc.source_id,
    kc.page_id,
    kc.content,
    kc.source_url,
    kc.source_title,
    kc.metadata,
    1 - (kc.embedding <=> query_embedding) as similarity
  from public.knowledge_chunks kc
  where kc.owner_id = target_owner_id
    and kc.embedding is not null
    and (
      (target_twin_id is null and target_website_ids is null)
      or (target_twin_id is not null and kc.twin_id = target_twin_id)
      or (target_website_ids is not null and kc.website_id = any(target_website_ids))
    )
    and 1 - (kc.embedding <=> query_embedding) >= match_threshold
  order by kc.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 20);
$$;

-- -----------------------------------------------------------------------------
-- 6. workflows & workflow_executions
-- -----------------------------------------------------------------------------
create table if not exists public.workflows (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  twin_id uuid references public.digital_twins(id) on delete set null,
  name text not null,
  description text not null default '',
  trigger_type text not null check (trigger_type in ('keyword_match', 'lead_detected', 'unanswered_question', 'document_uploaded', 'manual', 'webhook')),
  trigger_config jsonb not null default '{}'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  last_run_at timestamptz,
  run_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_workflows_owner on public.workflows(owner_id);

create trigger trg_workflows_updated_at
  before update on public.workflows
  for each row execute function public.set_updated_at();

create table if not exists public.workflow_executions (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.workflows(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'awaiting_approval', 'running', 'completed', 'failed', 'canceled')),
  trigger_payload jsonb not null default '{}'::jsonb,
  step_logs jsonb not null default '[]'::jsonb,
  error_message text,
  retry_count integer not null default 0,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_workflow_executions_workflow on public.workflow_executions(workflow_id, started_at desc);
create index if not exists idx_workflow_executions_owner on public.workflow_executions(owner_id, started_at desc);

-- -----------------------------------------------------------------------------
-- 7. notifications
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  type text not null default 'info' check (type in ('info', 'lead', 'workflow', 'approval', 'warning', 'error')),
  title text not null,
  body text not null default '',
  link_url text,
  is_read boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_owner on public.notifications(owner_id, is_read, created_at desc);

-- -----------------------------------------------------------------------------
-- 8. audit_logs
-- -----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_actor on public.audit_logs(actor_id, created_at desc);
create index if not exists idx_audit_logs_org on public.audit_logs(organization_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 9. usage_records (normalized alias/rollup for multi-org & token tracking)
-- -----------------------------------------------------------------------------
create table if not exists public.usage_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  period_ym text not null default to_char(now(), 'YYYY-MM'),
  metric text not null check (metric in ('ai_message', 'agent_run', 'tokens_in', 'tokens_out', 'document_processed', 'workflow_run', 'voice_turn')),
  quantity integer not null default 1 check (quantity >= 0),
  estimated_cost_usd numeric(10, 6) not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_usage_records_user_period on public.usage_records(user_id, period_ym, metric);

-- -----------------------------------------------------------------------------
-- 10. Expand existing tables safely (non-breaking additive columns)
-- -----------------------------------------------------------------------------
alter table public.subscriptions drop constraint if exists subscriptions_plan_check;
alter table public.subscriptions
  add constraint subscriptions_plan_check
  check (plan in ('free', 'starter', 'pro', 'business', 'enterprise'));

alter table public.leads add column if not exists score integer not null default 0 check (score between 0 and 100);
alter table public.leads add column if not exists intent_level text not null default 'low' check (intent_level in ('low', 'medium', 'high'));
alter table public.leads add column if not exists history jsonb not null default '[]'::jsonb;

alter table public.messages add column if not exists feedback text check (feedback in ('up', 'down'));
alter table public.messages add column if not exists agent_type text;

alter table public.conversations alter column website_id drop not null;
alter table public.conversations alter column chatbot_id drop not null;
alter table public.conversations add column if not exists twin_id uuid references public.digital_twins(id) on delete set null;
alter table public.conversations add column if not exists agent_type text;
alter table public.conversations add column if not exists organization_id uuid references public.organizations(id) on delete set null;

alter table public.chatbots add column if not exists twin_id uuid references public.digital_twins(id) on delete set null;

alter table public.usage_logs drop constraint if exists usage_logs_event_type_check;
alter table public.usage_logs
  add constraint usage_logs_event_type_check
  check (event_type in ('ai_message', 'scan_page', 'embedding', 'insight_report', 'agent_run', 'document_processed', 'workflow_run'));

-- -----------------------------------------------------------------------------
-- 11. Row Level Security (RLS) on all new tables
-- -----------------------------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.digital_twins enable row level security;
alter table public.ai_agents enable row level security;
alter table public.knowledge_sources enable row level security;
alter table public.workflows enable row level security;
alter table public.workflow_executions enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.usage_records enable row level security;

-- organizations
create policy "orgs_select_member_or_admin" on public.organizations
  for select using (owner_id = auth.uid() or public.is_org_member(id) or public.is_admin());
create policy "orgs_insert_owner" on public.organizations
  for insert with check (owner_id = auth.uid());
create policy "orgs_update_owner_or_admin" on public.organizations
  for update using (owner_id = auth.uid() or public.is_org_admin(id) or public.is_admin());
create policy "orgs_delete_owner_or_admin" on public.organizations
  for delete using (owner_id = auth.uid() or public.is_admin());

-- organization_members
create policy "org_members_select_member" on public.organization_members
  for select using (user_id = auth.uid() or public.is_org_member(organization_id) or public.is_admin());
create policy "org_members_insert_admin" on public.organization_members
  for insert with check (public.is_org_admin(organization_id) or public.is_admin());
create policy "org_members_update_admin" on public.organization_members
  for update using (public.is_org_admin(organization_id) or public.is_admin());
create policy "org_members_delete_admin" on public.organization_members
  for delete using (public.is_org_admin(organization_id) or user_id = auth.uid() or public.is_admin());

-- digital_twins
create policy "twins_select_own" on public.digital_twins
  for select using (owner_id = auth.uid() or (organization_id is not null and public.is_org_member(organization_id)) or public.is_admin());
create policy "twins_insert_own" on public.digital_twins
  for insert with check (owner_id = auth.uid());
create policy "twins_update_own" on public.digital_twins
  for update using (owner_id = auth.uid() or public.is_admin());
create policy "twins_delete_own" on public.digital_twins
  for delete using (owner_id = auth.uid() or public.is_admin());

-- ai_agents
create policy "agents_select_own" on public.ai_agents
  for select using (owner_id = auth.uid() or (organization_id is not null and public.is_org_member(organization_id)) or public.is_admin());
create policy "agents_insert_own" on public.ai_agents
  for insert with check (owner_id = auth.uid());
create policy "agents_update_own" on public.ai_agents
  for update using (owner_id = auth.uid() or public.is_admin());
create policy "agents_delete_own" on public.ai_agents
  for delete using (owner_id = auth.uid() or public.is_admin());

-- knowledge_sources
create policy "ks_select_own" on public.knowledge_sources
  for select using (owner_id = auth.uid() or (organization_id is not null and public.is_org_member(organization_id)) or public.is_admin());
create policy "ks_insert_own" on public.knowledge_sources
  for insert with check (owner_id = auth.uid());
create policy "ks_update_own" on public.knowledge_sources
  for update using (owner_id = auth.uid() or public.is_admin());
create policy "ks_delete_own" on public.knowledge_sources
  for delete using (owner_id = auth.uid() or public.is_admin());

-- workflows
create policy "wf_select_own" on public.workflows
  for select using (owner_id = auth.uid() or (organization_id is not null and public.is_org_member(organization_id)) or public.is_admin());
create policy "wf_insert_own" on public.workflows
  for insert with check (owner_id = auth.uid());
create policy "wf_update_own" on public.workflows
  for update using (owner_id = auth.uid() or public.is_admin());
create policy "wf_delete_own" on public.workflows
  for delete using (owner_id = auth.uid() or public.is_admin());

-- workflow_executions
create policy "wfe_select_own" on public.workflow_executions
  for select using (owner_id = auth.uid() or public.is_admin());
create policy "wfe_insert_own" on public.workflow_executions
  for insert with check (owner_id = auth.uid());
create policy "wfe_update_own" on public.workflow_executions
  for update using (owner_id = auth.uid() or public.is_admin());

-- notifications
create policy "notif_select_own" on public.notifications
  for select using (owner_id = auth.uid() or public.is_admin());
create policy "notif_insert_own" on public.notifications
  for insert with check (owner_id = auth.uid());
create policy "notif_update_own" on public.notifications
  for update using (owner_id = auth.uid() or public.is_admin());
create policy "notif_delete_own" on public.notifications
  for delete using (owner_id = auth.uid() or public.is_admin());

-- audit_logs (users see their own or their org's; admins see all)
create policy "audit_select_own_or_admin" on public.audit_logs
  for select using (actor_id = auth.uid() or (organization_id is not null and public.is_org_admin(organization_id)) or public.is_admin());
create policy "audit_insert_auth" on public.audit_logs
  for insert with check (auth.uid() is not null and actor_id = auth.uid());

-- usage_records
create policy "usage_records_select_own" on public.usage_records
  for select using (user_id = auth.uid() or public.is_admin());
create policy "usage_records_insert_own" on public.usage_records
  for insert with check (user_id = auth.uid());
