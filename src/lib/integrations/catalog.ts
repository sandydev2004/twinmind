export interface IntegrationCatalogItem {
  provider: string;
  name: string;
  category: "Workspace" | "Messaging" | "CRM" | "Automation";
  description: string;
  authType: "OAuth 2.0" | "Bot Token" | "API Key" | "Webhook Secret";
  requiredEnvHint: string;
}

export const INTEGRATION_CATALOG: IntegrationCatalogItem[] = [
  {
    provider: "gmail",
    name: "Gmail",
    category: "Workspace",
    description: "Send approved follow-up drafts and read customer support threads.",
    authType: "OAuth 2.0",
    requiredEnvHint: "GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET",
  },
  {
    provider: "google_drive",
    name: "Google Drive",
    category: "Workspace",
    description: "Sync authorized Docs and PDFs into your AI Knowledge Base.",
    authType: "OAuth 2.0",
    requiredEnvHint: "GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET",
  },
  {
    provider: "google_sheets",
    name: "Google Sheets",
    category: "Workspace",
    description: "Export qualified leads and analytics snapshots to a spreadsheet.",
    authType: "OAuth 2.0",
    requiredEnvHint: "GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET",
  },
  {
    provider: "slack",
    name: "Slack",
    category: "Messaging",
    description: "Deliver real-time lead alerts, unanswered questions, and workflow approvals.",
    authType: "OAuth 2.0",
    requiredEnvHint: "SLACK_BOT_TOKEN & SLACK_SIGNING_SECRET",
  },
  {
    provider: "whatsapp",
    name: "WhatsApp Business API",
    category: "Messaging",
    description: "Connect your AI Digital Twin to verified WhatsApp Business numbers.",
    authType: "API Key",
    requiredEnvHint: "WHATSAPP_PHONE_NUMBER_ID & WHATSAPP_ACCESS_TOKEN",
  },
  {
    provider: "discord",
    name: "Discord",
    category: "Messaging",
    description: "Assist community channels with grounded AI answers and alerts.",
    authType: "Bot Token",
    requiredEnvHint: "DISCORD_BOT_TOKEN & DISCORD_PUBLIC_KEY",
  },
  {
    provider: "telegram",
    name: "Telegram",
    category: "Messaging",
    description: "Deploy a Telegram bot connected directly to your knowledge base.",
    authType: "Bot Token",
    requiredEnvHint: "TELEGRAM_BOT_TOKEN",
  },
  {
    provider: "crm",
    name: "CRM Platforms (HubSpot / Zoho)",
    category: "CRM",
    description: "Sync consented, scored leads into your sales pipeline after approval.",
    authType: "API Key",
    requiredEnvHint: "CRM_API_KEY & CRM_BASE_URL",
  },
  {
    provider: "webhook",
    name: "Signed Webhooks",
    category: "Automation",
    description: "Send signed event payloads to your own backend or Zapier/Make.",
    authType: "Webhook Secret",
    requiredEnvHint: "Endpoint URL & HMAC signing secret",
  },
];
