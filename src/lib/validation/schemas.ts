import { z } from "zod";

export const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(100),
    email: z.string().trim().email("Enter a valid email address.").max(200),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128)
      .regex(/[A-Z]/, "Password must contain at least one uppercase letter.")
      .regex(/[a-z]/, "Password must contain at least one lowercase letter.")
      .regex(/[0-9]/, "Password must contain at least one number."),
    confirmPassword: z.string(),
    acceptedTerms: z.literal(true, {
      message: "You must accept the terms and conditions.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128)
      .regex(/[A-Z]/, "Include an uppercase letter.")
      .regex(/[a-z]/, "Include a lowercase letter.")
      .regex(/[0-9]/, "Include a number."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const onboardingSchema = z.object({
  full_name: z.string().trim().min(1).max(100).optional(),
  business_name: z.string().trim().max(150).optional().or(z.literal("")),
  business_type: z.string().trim().max(100).optional().or(z.literal("")),
  website_url: z.string().trim().max(500).optional().or(z.literal("")),
});

export const createWebsiteSchema = z.object({
  url: z.string().trim().min(3, "Enter a website URL.").max(500),
  display_name: z.string().trim().min(1).max(100).optional(),
  rescan_schedule: z.enum(["manual", "daily", "weekly", "monthly"]).default("manual"),
});

export const verifyWebsiteSchema = z.object({
  method: z.enum(["dns_txt", "meta_tag", "well_known"]),
});

export const updateWebsiteSchema = z.object({
  display_name: z.string().trim().min(1).max(100).optional(),
  rescan_schedule: z.enum(["manual", "daily", "weekly", "monthly"]).optional(),
});

export const chatbotSchema = z.object({
  website_id: z.string().uuid("Select a valid website."),
  twin_id: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(2).max(80),
  business_name: z.string().trim().min(2).max(120),
  welcome_message: z.string().trim().min(2).max(400),
  primary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a valid hex color (e.g. #2563eb)."),
  icon: z.enum(["sparkles", "bot", "message-circle", "brain", "zap", "help-circle"]),
  position: z.enum(["bottom-right", "bottom-left"]),
  language: z.enum(["auto", "en", "hi"]),
  tone: z.enum(["professional", "friendly", "concise", "technical"]),
  suggested_questions: z.array(z.string().trim().min(1).max(120)).max(6).default([]),
  human_support_contact: z.string().trim().max(200).optional().or(z.literal("")),
  lead_capture_enabled: z.boolean().default(true),
  consent_text: z.string().trim().min(10).max(400),
  allowed_origins: z.array(z.string().trim().max(255)).max(10).default([]),
  is_active: z.boolean().default(true),
});

export const widgetChatSchema = z.object({
  sessionId: z.string().trim().min(8).max(120),
  message: z.string().trim().min(1, "Message cannot be empty.").max(2000),
});

export const widgetLeadSchema = z.object({
  sessionId: z.string().trim().min(8).max(120),
  name: z.string().trim().min(2, "Please provide your name.").max(120),
  email: z.string().trim().email("Please enter a valid email address.").max(200),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  enquiry: z.string().trim().min(5, "Please briefly describe your enquiry.").max(1500),
  consentGiven: z.literal(true, {
    message: "Please provide consent before submitting your contact details.",
  }),
});

export const updateLeadSchema = z.object({
  status: z.enum(["new", "contacted", "qualified", "archived"]).optional(),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const updateSettingsSchema = z.object({
  full_name: z.string().trim().min(2).max(100).optional(),
  business_name: z.string().trim().max(150).optional().or(z.literal("")),
  business_type: z.string().trim().max(100).optional().or(z.literal("")),
  website_url: z.string().trim().max(500).optional().or(z.literal("")),
  retention_days: z.number().int().min(7).max(3650).optional(),
});

export const billingCheckoutSchema = z.object({
  plan: z.enum(["starter", "pro", "business", "enterprise"]),
  provider: z.enum(["stripe", "razorpay"]),
});

export const abuseReportSchema = z.object({
  target_url: z.string().trim().max(500).optional().or(z.literal("")),
  website_id: z.string().uuid().optional(),
  reason: z.string().trim().min(3).max(200),
  details: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const adminUpdateUserSchema = z.object({
  role: z.enum(["user", "admin", "super_admin"]).optional(),
  is_suspended: z.boolean().optional(),
});

export const adminGrantRoleSchema = z.object({
  email: z.string().trim().email("Enter a valid registered email address.").max(200),
  role: z.enum(["admin", "super_admin"]),
});

export const adminManageRoleSchema = z.object({
  userId: z.string().trim().min(1, "User ID is required.").max(200),
  role: z.enum(["user", "admin", "super_admin"]),
  is_suspended: z.boolean().optional(),
});

export const adminUpdateSubscriptionSchema = z.object({
  plan: z.enum(["free", "starter", "pro", "business", "enterprise"]),
  status: z.enum(["active", "trialing", "past_due", "canceled", "incomplete"]).optional(),
});

export const adminUpdateAbuseSchema = z.object({
  status: z.enum(["open", "investigating", "resolved", "dismissed"]),
});

// ---- Workforce Schemas ----

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, "Organization name must be at least 2 characters.").max(120),
});

export const inviteMemberSchema = z.object({
  organization_id: z.string().uuid(),
  email: z.string().trim().email("Enter a valid email address."),
  role: z.enum(["admin", "member", "viewer"]).default("member"),
});

export const digitalTwinSchema = z.object({
  name: z.string().trim().min(2, "Twin name is required.").max(100),
  avatar_url: z.string().trim().max(500).optional().or(z.literal("")),
  business_identity: z.string().trim().max(1000).default(""),
  personality: z.string().trim().max(500).default("Professional, empathetic, and accurate"),
  instructions: z.string().trim().max(4000).default(""),
  response_style: z
    .enum(["professional", "friendly", "concise", "technical", "persuasive"])
    .default("professional"),
  language_preference: z.enum(["auto", "en", "hi"]).default("auto"),
  greeting: z.string().trim().max(400).default("Hello! I am your AI Digital Twin. How can I help?"),
  response_boundaries: z
    .string()
    .trim()
    .max(2000)
    .default("Answer strictly from connected business knowledge."),
  ai_model: z.string().trim().max(80).default("gemini-3.1-flash-lite"),
  temperature: z.number().min(0).max(1).default(0.3),
  website_ids: z.array(z.string().uuid()).max(20).default([]),
  is_active: z.boolean().default(true),
});

export const aiAgentSchema = z.object({
  agent_type: z.enum(["support", "sales", "research", "marketing", "analyst", "document", "workflow"]),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(600).default(""),
  twin_id: z.string().uuid().optional().nullable(),
  system_prompt: z.string().trim().max(4000).default(""),
  permissions: z.array(z.string().trim().max(60)).max(20).default(["knowledge:read"]),
  requires_approval_for_external: z.boolean().default(true),
  is_enabled: z.boolean().default(true),
});

export const manualKnowledgeSourceSchema = z.object({
  title: z.string().trim().min(2, "Title is required.").max(180),
  folder: z.string().trim().min(1).max(80).default("General"),
  source_type: z.enum(["faq", "catalogue", "business_info", "manual", "txt"]).default("manual"),
  twin_id: z.string().uuid().optional().nullable(),
  content: z.string().trim().min(10, "Provide at least 10 characters of knowledge.").max(50000),
});

export const chatStreamSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  twinId: z.string().uuid().optional().nullable(),
  agentType: z
    .enum(["support", "sales", "research", "marketing", "analyst", "document", "workflow"])
    .optional(),
  language: z.enum(["auto", "en", "hi"]).default("auto"),
  message: z.string().trim().min(1, "Message cannot be empty.").max(4000),
  attachmentText: z.string().max(15000).optional(),
  attachmentName: z.string().max(200).optional(),
});

export const messageFeedbackSchema = z.object({
  feedback: z.enum(["up", "down"]),
});

export const workflowStepSchema = z.object({
  id: z.string().trim().min(1).max(60),
  type: z.enum(["trigger", "condition", "ai_process", "action", "notification", "approval"]),
  label: z.string().trim().min(1).max(120),
  config: z.record(z.string(), z.unknown()).default({}),
});

export const workflowSchema = z.object({
  name: z.string().trim().min(2, "Workflow name is required.").max(120),
  description: z.string().trim().max(600).default(""),
  twin_id: z.string().uuid().optional().nullable(),
  trigger_type: z.enum([
    "keyword_match",
    "lead_detected",
    "unanswered_question",
    "document_uploaded",
    "manual",
    "webhook",
  ]),
  trigger_config: z.record(z.string(), z.unknown()).default({}),
  steps: z.array(workflowStepSchema).min(1).max(20),
  is_active: z.boolean().default(true),
});

export const executeWorkflowSchema = z.object({
  payload: z.record(z.string(), z.unknown()).default({}),
  approved: z.boolean().optional(),
  retryExecutionId: z.string().uuid().optional(),
});
