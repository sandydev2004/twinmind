export type UserRole = "user" | "admin" | "super_admin";

export type OrgRole = "owner" | "admin" | "member" | "viewer";

export type PlanTier = "free" | "starter" | "pro" | "business" | "enterprise";

export type SubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "incomplete";

export type BillingProvider = "none" | "stripe" | "razorpay";

export type ScanStatus =
  | "pending"
  | "initializing"
  | "discovering"
  | "extracting"
  | "processing"
  | "embedding"
  | "indexing"
  | "completed"
  | "failed";

export type RescanSchedule = "manual" | "daily" | "weekly" | "monthly";

export type VerificationMethod = "dns_txt" | "meta_tag" | "well_known";

export type LeadStatus = "new" | "contacted" | "qualified" | "archived";

export type LeadIntentLevel = "low" | "medium" | "high";

export type AgentType =
  | "support"
  | "sales"
  | "research"
  | "marketing"
  | "analyst"
  | "document"
  | "workflow";

export type KnowledgeSourceType =
  | "website"
  | "pdf"
  | "docx"
  | "txt"
  | "faq"
  | "catalogue"
  | "business_info"
  | "manual";

export type WorkflowTriggerType =
  | "keyword_match"
  | "lead_detected"
  | "unanswered_question"
  | "document_uploaded"
  | "manual"
  | "webhook";

export type WorkflowExecutionStatus =
  | "pending"
  | "awaiting_approval"
  | "running"
  | "completed"
  | "failed"
  | "canceled";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  business_name: string | null;
  business_type: string | null;
  website_url: string | null;
  role: UserRole;
  is_suspended: boolean;
  onboarding_completed: boolean;
  retention_days: number;
  created_at: string;
  updated_at: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  logo_url: string | null;
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface OrganizationMember {
  id: string;
  organization_id: string;
  user_id: string | null;
  invited_email: string | null;
  role: OrgRole;
  status: "active" | "invited" | "suspended";
  created_at: string;
  updated_at: string;
}

export interface DigitalTwin {
  id: string;
  owner_id: string;
  organization_id: string | null;
  name: string;
  avatar_url: string | null;
  business_identity: string;
  personality: string;
  instructions: string;
  response_style: "professional" | "friendly" | "concise" | "technical" | "persuasive";
  language_preference: "auto" | "en" | "hi";
  greeting: string;
  response_boundaries: string;
  ai_provider: "gemini";
  ai_model: string;
  temperature: number;
  website_ids: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AiAgent {
  id: string;
  owner_id: string;
  organization_id: string | null;
  twin_id: string | null;
  agent_type: AgentType;
  name: string;
  description: string;
  system_prompt: string;
  permissions: string[];
  requires_approval_for_external: boolean;
  is_enabled: boolean;
  config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeSource {
  id: string;
  owner_id: string;
  organization_id: string | null;
  twin_id: string | null;
  website_id: string | null;
  folder: string;
  source_type: KnowledgeSourceType;
  title: string;
  source_uri: string | null;
  file_size_bytes: number | null;
  mime_type: string | null;
  raw_content: string | null;
  content_hash: string | null;
  chunk_count: number;
  status: "pending" | "processing" | "indexed" | "failed";
  error_message: string | null;
  last_synced_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Website {
  id: string;
  owner_id: string;
  url: string;
  normalized_origin: string;
  hostname: string;
  display_name: string;
  verification_token: string;
  verification_method: VerificationMethod | null;
  verified_at: string | null;
  scan_status: ScanStatus;
  scan_progress: number;
  scan_error: string | null;
  pages_discovered: number;
  pages_scanned: number;
  pages_failed: number;
  last_scan_at: string | null;
  rescan_schedule: RescanSchedule;
  next_scan_at: string | null;
  max_pages: number;
  created_at: string;
  updated_at: string;
}

export interface WebsitePage {
  id: string;
  website_id: string;
  owner_id: string;
  url: string;
  title: string | null;
  content_hash: string | null;
  char_count: number;
  chunk_count: number;
  http_status: number | null;
  status: "discovered" | "scanned" | "failed" | "skipped";
  error_message: string | null;
  last_crawled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeChunk {
  id: string;
  website_id: string | null;
  source_id?: string | null;
  twin_id?: string | null;
  page_id: string | null;
  owner_id: string;
  chunk_index: number;
  content: string;
  token_count: number;
  source_url: string;
  source_title: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Chatbot {
  id: string;
  owner_id: string;
  website_id: string;
  twin_id?: string | null;
  public_bot_id: string;
  name: string;
  business_name: string;
  welcome_message: string;
  primary_color: string;
  icon: string;
  position: "bottom-right" | "bottom-left";
  language: "auto" | "en" | "hi";
  tone: "professional" | "friendly" | "concise" | "technical";
  suggested_questions: string[];
  human_support_contact: string | null;
  lead_capture_enabled: boolean;
  consent_text: string;
  allowed_origins: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SourceReference {
  title: string;
  url: string;
  similarity?: number;
}

export interface Conversation {
  id: string;
  owner_id: string;
  website_id: string | null;
  chatbot_id: string | null;
  twin_id?: string | null;
  agent_type?: AgentType | null;
  organization_id?: string | null;
  visitor_session_id: string;
  title: string | null;
  language: string;
  message_count: number;
  has_unanswered: boolean;
  lead_captured: boolean;
  started_at: string;
  last_message_at: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Message {
  id: string;
  owner_id: string;
  conversation_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  sources: SourceReference[];
  is_unanswered: boolean;
  confidence: number | null;
  latency_ms: number | null;
  feedback?: "up" | "down" | null;
  agent_type?: AgentType | null;
  token_usage: Record<string, unknown>;
  created_at: string;
}

export interface Lead {
  id: string;
  owner_id: string;
  website_id: string;
  chatbot_id: string;
  conversation_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  enquiry: string;
  consent_given: boolean;
  consent_at: string;
  status: LeadStatus;
  score?: number;
  intent_level?: LeadIntentLevel;
  history?: Array<{ at: string; event: string }>;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkflowStep {
  id: string;
  type: "trigger" | "condition" | "ai_process" | "action" | "notification" | "approval";
  label: string;
  config: Record<string, unknown>;
}

export interface Workflow {
  id: string;
  owner_id: string;
  organization_id: string | null;
  twin_id: string | null;
  name: string;
  description: string;
  trigger_type: WorkflowTriggerType;
  trigger_config: Record<string, unknown>;
  steps: WorkflowStep[];
  is_active: boolean;
  last_run_at: string | null;
  run_count: number;
  created_at: string;
  updated_at: string;
}

export interface WorkflowStepLog {
  stepId: string;
  label: string;
  type: WorkflowStep["type"];
  status: "completed" | "skipped" | "awaiting_approval" | "failed";
  detail: string;
  at: string;
}

export interface WorkflowExecution {
  id: string;
  workflow_id: string;
  owner_id: string;
  status: WorkflowExecutionStatus;
  trigger_payload: Record<string, unknown>;
  step_logs: WorkflowStepLog[];
  error_message: string | null;
  retry_count: number;
  started_at: string;
  completed_at: string | null;
}

export interface AppNotification {
  id: string;
  owner_id: string;
  organization_id: string | null;
  type: "info" | "lead" | "workflow" | "approval" | "warning" | "error";
  title: string;
  body: string;
  link_url: string | null;
  is_read: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  organization_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface BillingHistoryItem {
  id: string;
  date: string;
  amount: number;
  currency: string;
  plan: PlanTier;
  status: "paid" | "pending" | "failed" | "refunded";
  provider: BillingProvider;
  invoice_url?: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  plan: PlanTier;
  status: SubscriptionStatus;
  provider: BillingProvider;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
  current_period_start: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  billing_history: BillingHistoryItem[];
  created_at: string;
  updated_at: string;
}

export interface UsageLog {
  id: string;
  user_id: string;
  website_id: string | null;
  chatbot_id: string | null;
  event_type:
    | "ai_message"
    | "scan_page"
    | "embedding"
    | "insight_report"
    | "agent_run"
    | "document_processed"
    | "workflow_run";
  quantity: number;
  period_ym: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Integration {
  id: string;
  owner_id: string;
  website_id: string | null;
  provider: string;
  name: string;
  config: Record<string, unknown>;
  status: "active" | "inactive" | "error" | "pending";
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminLog {
  id: string;
  actor_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  severity: "info" | "warning" | "error" | "critical";
  details: Record<string, unknown>;
  created_at: string;
}

export interface AbuseReport {
  id: string;
  reporter_id: string | null;
  website_id: string | null;
  target_url: string | null;
  reason: string;
  details: string | null;
  status: "open" | "investigating" | "resolved" | "dismissed";
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface AiInsightSummary {
  topQuestions: Array<{ question: string; count: number }>;
  popularTopics: Array<{ topic: string; mentions: number }>;
  unansweredPatterns: string[];
  customerConcerns: string[];
  interestTrends: string[];
  suggestions: string[];
}

export interface AiInsightRecord {
  id: string;
  owner_id: string;
  website_id: string | null;
  period_start: string;
  period_end: string;
  conversation_count: number;
  summary: AiInsightSummary;
  created_at: string;
}
