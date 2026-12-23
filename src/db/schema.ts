import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  real,
  numeric,
  jsonb,
  timestamp,
  vector,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// =============================================================================
// TwinMind AI - Drizzle ORM PostgreSQL + pgvector Schema (Neon)
// User IDs use `text` to seamlessly match Neon Managed Better Auth user IDs
// (whether UUID or string format). All domain resource IDs use PostgreSQL UUID.
// =============================================================================

// 1. profiles (application profile linked 1:1 to Neon Managed Better Auth user)
export const profiles = pgTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    fullName: text("full_name"),
    businessName: text("business_name"),
    businessType: text("business_type"),
    websiteUrl: text("website_url"),
    role: text("role").notNull().default("user"), // 'user' | 'admin' | 'super_admin'
    isSuspended: boolean("is_suspended").notNull().default(false),
    onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
    retentionDays: integer("retention_days").notNull().default(90),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_profiles_role").on(table.role),
    index("idx_profiles_email").on(table.email),
  ]
);

// 2. organizations
export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    logoUrl: text("logo_url"),
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_organizations_owner").on(table.ownerId)]
);

// 3. organization_members
export const organizationMembers = pgTable(
  "organization_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => profiles.id, { onDelete: "cascade" }),
    invitedEmail: text("invited_email"),
    role: text("role").notNull().default("member"), // 'owner' | 'admin' | 'member' | 'viewer'
    status: text("status").notNull().default("active"), // 'active' | 'invited' | 'suspended'
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_org_members_org").on(table.organizationId),
    index("idx_org_members_user").on(table.userId),
    uniqueIndex("idx_org_members_unique_user").on(table.organizationId, table.userId),
  ]
);

// 4. websites
export const websites = pgTable(
  "websites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    url: text("url").notNull(),
    normalizedOrigin: text("normalized_origin").notNull(),
    hostname: text("hostname").notNull(),
    displayName: text("display_name").notNull(),
    verificationToken: text("verification_token").notNull().unique(),
    verificationMethod: text("verification_method"), // 'dns_txt' | 'meta_tag' | 'well_known'
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    scanStatus: text("scan_status").notNull().default("pending"),
    scanProgress: integer("scan_progress").notNull().default(0),
    scanError: text("scan_error"),
    pagesDiscovered: integer("pages_discovered").notNull().default(0),
    pagesScanned: integer("pages_scanned").notNull().default(0),
    pagesFailed: integer("pages_failed").notNull().default(0),
    lastScanAt: timestamp("last_scan_at", { withTimezone: true }),
    rescanSchedule: text("rescan_schedule").notNull().default("manual"),
    nextScanAt: timestamp("next_scan_at", { withTimezone: true }),
    maxPages: integer("max_pages").notNull().default(25),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_websites_owner").on(table.ownerId),
    index("idx_websites_status").on(table.scanStatus),
    uniqueIndex("idx_websites_owner_origin").on(table.ownerId, table.normalizedOrigin),
  ]
);

// 5. website_pages
export const websitePages = pgTable(
  "website_pages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    title: text("title"),
    contentHash: text("content_hash"),
    charCount: integer("char_count").notNull().default(0),
    chunkCount: integer("chunk_count").notNull().default(0),
    httpStatus: integer("http_status"),
    status: text("status").notNull().default("discovered"),
    errorMessage: text("error_message"),
    lastCrawledAt: timestamp("last_crawled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_website_pages_website").on(table.websiteId),
    index("idx_website_pages_owner").on(table.ownerId),
    uniqueIndex("idx_website_pages_unique_url").on(table.websiteId, table.url),
  ]
);

// 6. digital_twins
export const digitalTwins = pgTable(
  "digital_twins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    avatarUrl: text("avatar_url"),
    businessIdentity: text("business_identity").notNull().default(""),
    personality: text("personality")
      .notNull()
      .default("Professional, empathetic, and accurate"),
    instructions: text("instructions").notNull().default(""),
    responseStyle: text("response_style").notNull().default("professional"),
    languagePreference: text("language_preference").notNull().default("auto"),
    greeting: text("greeting")
      .notNull()
      .default("Hello! I am your AI Digital Twin. How can I help you today?"),
    responseBoundaries: text("response_boundaries")
      .notNull()
      .default("Answer strictly from connected business knowledge."),
    aiProvider: text("ai_provider").notNull().default("gemini"),
    aiModel: text("ai_model").notNull().default("gemini-3.1-flash-lite"),
    temperature: real("temperature").notNull().default(0.3),
    websiteIds: text("website_ids").array().notNull().default([]),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_digital_twins_owner").on(table.ownerId),
    index("idx_digital_twins_org").on(table.organizationId),
  ]
);

// 7. ai_agents
export const aiAgents = pgTable(
  "ai_agents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    twinId: uuid("twin_id").references(() => digitalTwins.id, { onDelete: "set null" }),
    agentType: text("agent_type").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    systemPrompt: text("system_prompt").notNull().default(""),
    permissions: text("permissions").array().notNull().default(["knowledge:read"]),
    requiresApprovalForExternal: boolean("requires_approval_for_external")
      .notNull()
      .default(true),
    isEnabled: boolean("is_enabled").notNull().default(true),
    config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_ai_agents_owner").on(table.ownerId),
    index("idx_ai_agents_type").on(table.ownerId, table.agentType),
  ]
);

// 8. knowledge_sources
export const knowledgeSources = pgTable(
  "knowledge_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    twinId: uuid("twin_id").references(() => digitalTwins.id, { onDelete: "set null" }),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "set null" }),
    folder: text("folder").notNull().default("General"),
    sourceType: text("source_type").notNull(),
    title: text("title").notNull(),
    sourceUri: text("source_uri"),
    storageKey: text("storage_key"), // Neon Object Storage key when uploaded
    fileSizeBytes: integer("file_size_bytes"),
    mimeType: text("mime_type"),
    rawContent: text("raw_content"),
    contentHash: text("content_hash"),
    chunkCount: integer("chunk_count").notNull().default(0),
    status: text("status").notNull().default("pending"), // 'pending' | 'processing' | 'indexed' | 'failed'
    errorMessage: text("error_message"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_knowledge_sources_owner").on(table.ownerId, table.folder),
    index("idx_knowledge_sources_twin").on(table.twinId),
    index("idx_knowledge_sources_status").on(table.ownerId, table.status),
  ]
);

// 9. knowledge_chunks (pgvector 768-dim cosine HNSW index)
export const knowledgeChunks = pgTable(
  "knowledge_chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id").references(() => knowledgeSources.id, {
      onDelete: "cascade",
    }),
    twinId: uuid("twin_id").references(() => digitalTwins.id, { onDelete: "set null" }),
    pageId: uuid("page_id").references(() => websitePages.id, { onDelete: "cascade" }),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull().default(0),
    content: text("content").notNull(),
    tokenCount: integer("token_count").notNull().default(0),
    sourceUrl: text("source_url").notNull(),
    sourceTitle: text("source_title"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    embedding: vector("embedding", { dimensions: 768 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_knowledge_chunks_website").on(table.websiteId),
    index("idx_knowledge_chunks_source").on(table.sourceId),
    index("idx_knowledge_chunks_twin").on(table.twinId),
    index("idx_knowledge_chunks_owner").on(table.ownerId),
    index("idx_knowledge_chunks_embedding_hnsw").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops")
    ),
  ]
);

// 10. chatbots
export const chatbots = pgTable(
  "chatbots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    twinId: uuid("twin_id").references(() => digitalTwins.id, { onDelete: "set null" }),
    publicBotId: text("public_bot_id").notNull().unique(),
    name: text("name").notNull(),
    businessName: text("business_name").notNull(),
    welcomeMessage: text("welcome_message")
      .notNull()
      .default("Hi! Ask me anything about our business."),
    primaryColor: text("primary_color").notNull().default("#2563eb"),
    icon: text("icon").notNull().default("sparkles"),
    position: text("position").notNull().default("bottom-right"),
    language: text("language").notNull().default("auto"),
    tone: text("tone").notNull().default("professional"),
    suggestedQuestions: text("suggested_questions").array().notNull().default([]),
    humanSupportContact: text("human_support_contact"),
    leadCaptureEnabled: boolean("lead_capture_enabled").notNull().default(true),
    consentText: text("consent_text")
      .notNull()
      .default("I agree to share my contact details so this business can respond to my enquiry."),
    allowedOrigins: text("allowed_origins").array().notNull().default([]),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_chatbots_owner").on(table.ownerId),
    index("idx_chatbots_website").on(table.websiteId),
    index("idx_chatbots_public_id").on(table.publicBotId),
  ]
);

// 11. conversations
export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "cascade" }),
    chatbotId: uuid("chatbot_id").references(() => chatbots.id, { onDelete: "cascade" }),
    twinId: uuid("twin_id").references(() => digitalTwins.id, { onDelete: "set null" }),
    agentType: text("agent_type"),
    visitorSessionId: text("visitor_session_id").notNull(),
    title: text("title"),
    language: text("language").notNull().default("en"),
    messageCount: integer("message_count").notNull().default(0),
    hasUnanswered: boolean("has_unanswered").notNull().default(false),
    leadCaptured: boolean("lead_captured").notNull().default(false),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_conversations_owner_last").on(table.ownerId, table.lastMessageAt),
    index("idx_conversations_chatbot").on(table.chatbotId, table.visitorSessionId),
  ]
);

// 12. messages
export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // 'user' | 'assistant' | 'system'
    content: text("content").notNull(),
    sources: jsonb("sources")
      .$type<Array<{ title: string; url: string; similarity?: number }>>()
      .notNull()
      .default([]),
    isUnanswered: boolean("is_unanswered").notNull().default(false),
    confidence: real("confidence"),
    latencyMs: integer("latency_ms"),
    feedback: text("feedback"), // 'up' | 'down' | null
    agentType: text("agent_type"),
    tokenUsage: jsonb("token_usage").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_messages_conv_created").on(table.conversationId, table.createdAt),
    index("idx_messages_owner_created").on(table.ownerId, table.createdAt),
  ]
);

// 13. leads
export const leads = pgTable(
  "leads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    chatbotId: uuid("chatbot_id")
      .notNull()
      .references(() => chatbots.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id").references(() => conversations.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    enquiry: text("enquiry").notNull(),
    consentGiven: boolean("consent_given").notNull().default(false),
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull().defaultNow(),
    status: text("status").notNull().default("new"), // 'new' | 'qualified' | 'contacted' | 'archived'
    score: integer("score").notNull().default(0),
    intentLevel: text("intent_level").notNull().default("low"), // 'low' | 'medium' | 'high'
    history: jsonb("history")
      .$type<Array<{ at: string; event: string }>>()
      .notNull()
      .default([]),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_leads_owner_created").on(table.ownerId, table.createdAt),
    index("idx_leads_status").on(table.ownerId, table.status),
  ]
);

// 14. subscriptions
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => profiles.id, { onDelete: "cascade" }),
    plan: text("plan").notNull().default("free"), // 'free' | 'starter' | 'pro' | 'business' | 'enterprise'
    status: text("status").notNull().default("active"),
    provider: text("provider").notNull().default("none"), // 'none' | 'stripe' | 'razorpay'
    providerCustomerId: text("provider_customer_id"),
    providerSubscriptionId: text("provider_subscription_id"),
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true })
      .notNull()
      .defaultNow(),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    billingHistory: jsonb("billing_history")
      .$type<Array<Record<string, unknown>>>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_subscriptions_plan_status").on(table.plan, table.status)]
);

// 15. usage_logs
export const usageLogs = pgTable(
  "usage_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "set null" }),
    chatbotId: uuid("chatbot_id").references(() => chatbots.id, { onDelete: "set null" }),
    eventType: text("event_type").notNull(),
    quantity: integer("quantity").notNull().default(1),
    periodYm: text("period_ym").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_usage_logs_user_period").on(table.userId, table.periodYm, table.eventType)]
);

// 16. usage_records
export const usageRecords = pgTable(
  "usage_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    periodYm: text("period_ym").notNull(),
    metric: text("metric").notNull(),
    quantity: integer("quantity").notNull().default(1),
    estimatedCostUsd: numeric("estimated_cost_usd", { precision: 10, scale: 6 })
      .notNull()
      .default("0"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_usage_records_user_period").on(table.userId, table.periodYm, table.metric)]
);

// 17. workflows
export const workflows = pgTable(
  "workflows",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    twinId: uuid("twin_id").references(() => digitalTwins.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    triggerType: text("trigger_type").notNull(),
    triggerConfig: jsonb("trigger_config")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    steps: jsonb("steps").$type<Array<Record<string, unknown>>>().notNull().default([]),
    isActive: boolean("is_active").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    runCount: integer("run_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_workflows_owner").on(table.ownerId)]
);

// 18. workflow_executions
export const workflowExecutions = pgTable(
  "workflow_executions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workflowId: uuid("workflow_id")
      .notNull()
      .references(() => workflows.id, { onDelete: "cascade" }),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    triggerPayload: jsonb("trigger_payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    stepLogs: jsonb("step_logs")
      .$type<Array<Record<string, unknown>>>()
      .notNull()
      .default([]),
    errorMessage: text("error_message"),
    retryCount: integer("retry_count").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    index("idx_wfe_workflow").on(table.workflowId, table.startedAt),
    index("idx_wfe_owner").on(table.ownerId, table.startedAt),
  ]
);

// 19. integrations
export const integrations = pgTable(
  "integrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    name: text("name").notNull(),
    config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").notNull().default("pending"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_integrations_owner").on(table.ownerId)]
);

// 20. notifications
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    type: text("type").notNull().default("info"),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    linkUrl: text("link_url"),
    isRead: boolean("is_read").notNull().default(false),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_notifications_owner").on(table.ownerId, table.isRead, table.createdAt)]
);

// 21. audit_logs
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: text("actor_id").references(() => profiles.id, { onDelete: "set null" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_audit_logs_actor").on(table.actorId, table.createdAt),
    index("idx_audit_logs_org").on(table.organizationId, table.createdAt),
  ]
);

// 22. admin_logs
export const adminLogs = pgTable(
  "admin_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: text("actor_id").references(() => profiles.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    severity: text("severity").notNull().default("info"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_admin_logs_created").on(table.createdAt),
    index("idx_admin_logs_severity").on(table.severity),
  ]
);

// 23. abuse_reports
export const abuseReports = pgTable(
  "abuse_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reporterId: text("reporter_id").references(() => profiles.id, { onDelete: "set null" }),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "set null" }),
    targetUrl: text("target_url"),
    reason: text("reason").notNull(),
    details: text("details"),
    status: text("status").notNull().default("open"),
    resolvedBy: text("resolved_by").references(() => profiles.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_abuse_reports_status").on(table.status, table.createdAt)]
);

// 24. ai_insights
export const aiInsights = pgTable(
  "ai_insights",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "cascade" }),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    conversationCount: integer("conversation_count").notNull().default(0),
    summary: jsonb("summary").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_ai_insights_owner_created").on(table.ownerId, table.createdAt)]
);
