import type { PlanTier } from "@/lib/types/database";

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  tagline: string;
  priceUsdMonthly: number;
  priceInrMonthly: number;
  limits: {
    maxTwins: number;
    maxAgents: number;
    maxWebsites: number;
    maxMessagesPerMonth: number;
    maxChatbots: number;
    maxPagesPerScan: number;
    maxWorkflows: number;
    maxTeamMembers: number;
    customBranding: boolean;
    autoRescan: boolean;
    advancedAnalytics: boolean;
    documentProcessing: boolean;
    voiceEnabled: boolean;
    advancedIntegrations: boolean;
    prioritySupport: boolean;
  };
  features: string[];
}

export const PLANS: Record<PlanTier, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Launch your first AI Digital Twin",
    priceUsdMonthly: 0,
    priceInrMonthly: 0,
    limits: {
      maxTwins: 1,
      maxAgents: 2,
      maxWebsites: 1,
      maxMessagesPerMonth: 100,
      maxChatbots: 1,
      maxPagesPerScan: 15,
      maxWorkflows: 1,
      maxTeamMembers: 1,
      customBranding: false,
      autoRescan: false,
      advancedAnalytics: false,
      documentProcessing: false,
      voiceEnabled: false,
      advancedIntegrations: false,
      prioritySupport: false,
    },
    features: [
      "1 AI Digital Twin",
      "100 AI messages / month",
      "1 verified website",
      "Basic analytics overview",
      "2 core AI agents",
    ],
  },
  starter: {
    id: "starter",
    name: "Starter",
    tagline: "For small businesses automating support",
    priceUsdMonthly: 15,
    priceInrMonthly: 1299,
    limits: {
      maxTwins: 2,
      maxAgents: 4,
      maxWebsites: 2,
      maxMessagesPerMonth: 1500,
      maxChatbots: 2,
      maxPagesPerScan: 25,
      maxWorkflows: 5,
      maxTeamMembers: 2,
      customBranding: true,
      autoRescan: false,
      advancedAnalytics: false,
      documentProcessing: true,
      voiceEnabled: false,
      advancedIntegrations: false,
      prioritySupport: false,
    },
    features: [
      "2 AI Digital Twins",
      "1,500 AI messages / month",
      "Website chatbot integration",
      "TXT / PDF / DOCX uploads",
      "5 basic automations",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "Full AI workforce for growing teams",
    priceUsdMonthly: 29,
    priceInrMonthly: 2499,
    limits: {
      maxTwins: 5,
      maxAgents: 7,
      maxWebsites: 5,
      maxMessagesPerMonth: 5000,
      maxChatbots: 5,
      maxPagesPerScan: 40,
      maxWorkflows: 20,
      maxTeamMembers: 5,
      customBranding: true,
      autoRescan: true,
      advancedAnalytics: true,
      documentProcessing: true,
      voiceEnabled: true,
      advancedIntegrations: false,
      prioritySupport: false,
    },
    features: [
      "5 AI Digital Twins & all 7 AI agents",
      "5,000 AI messages / month",
      "Voice chat (STT / TTS)",
      "Advanced analytics & AI insights",
      "Scheduled rescans & custom branding",
    ],
  },
  business: {
    id: "business",
    name: "Business",
    tagline: "Team collaboration & multi-site automation",
    priceUsdMonthly: 99,
    priceInrMonthly: 7999,
    limits: {
      maxTwins: 20,
      maxAgents: 7,
      maxWebsites: 20,
      maxMessagesPerMonth: 20000,
      maxChatbots: 25,
      maxPagesPerScan: 100,
      maxWorkflows: 100,
      maxTeamMembers: 25,
      customBranding: true,
      autoRescan: true,
      advancedAnalytics: true,
      documentProcessing: true,
      voiceEnabled: true,
      advancedIntegrations: true,
      prioritySupport: true,
    },
    features: [
      "20 AI Digital Twins & 20 websites",
      "20,000 AI messages / month",
      "Team RBAC collaboration (25 seats)",
      "Advanced workflows & webhooks",
      "Priority support",
    ],
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    tagline: "Custom governance, scale & dedicated support",
    priceUsdMonthly: 299,
    priceInrMonthly: 24999,
    limits: {
      maxTwins: 100,
      maxAgents: 7,
      maxWebsites: 100,
      maxMessagesPerMonth: 100000,
      maxChatbots: 100,
      maxPagesPerScan: 200,
      maxWorkflows: 500,
      maxTeamMembers: 250,
      customBranding: true,
      autoRescan: true,
      advancedAnalytics: true,
      documentProcessing: true,
      voiceEnabled: true,
      advancedIntegrations: true,
      prioritySupport: true,
    },
    features: [
      "Custom Digital Twin & website limits",
      "Multi-organization governance",
      "Advanced RBAC & audit logging",
      "Custom integrations & SLA",
      "Dedicated onboarding support",
    ],
  },
};

export const PLAN_LIST: PlanDefinition[] = [
  PLANS.free,
  PLANS.starter,
  PLANS.pro,
  PLANS.business,
  PLANS.enterprise,
];

export function getPlanDefinition(plan: string | null | undefined): PlanDefinition {
  if (plan === "starter") return PLANS.starter;
  if (plan === "pro") return PLANS.pro;
  if (plan === "business") return PLANS.business;
  if (plan === "enterprise") return PLANS.enterprise;
  return PLANS.free;
}

export function canAddWebsite(plan: PlanTier, currentCount: number): boolean {
  return currentCount < PLANS[plan].limits.maxWebsites;
}

export function canAddChatbot(plan: PlanTier, currentCount: number): boolean {
  return currentCount < PLANS[plan].limits.maxChatbots;
}

export function canAddDigitalTwin(plan: PlanTier, currentCount: number): boolean {
  return currentCount < PLANS[plan].limits.maxTwins;
}

export function canAddWorkflow(plan: PlanTier, currentCount: number): boolean {
  return currentCount < PLANS[plan].limits.maxWorkflows;
}

export function canSendAiMessage(plan: PlanTier, usedThisMonth: number): boolean {
  return usedThisMonth < PLANS[plan].limits.maxMessagesPerMonth;
}

export function canUseAutoRescan(plan: PlanTier): boolean {
  return PLANS[plan].limits.autoRescan;
}

export function canUseCustomBranding(plan: PlanTier): boolean {
  return PLANS[plan].limits.customBranding;
}

export function canUseVoice(plan: PlanTier): boolean {
  return PLANS[plan].limits.voiceEnabled;
}

export function canProcessDocuments(plan: PlanTier): boolean {
  return PLANS[plan].limits.documentProcessing;
}
