"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  ChevronDown,
  Globe,
  Languages,
  Loader2,
  Lock,
  Menu,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PLAN_LIST } from "@/lib/billing/plans";
import { AGENT_LIST } from "@/lib/agents/registry";

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Verify Your Domain",
    description:
      "Connect your business website and confirm ownership with DNS TXT, an HTML meta tag, or a well-known file before crawling begins.",
    icon: ShieldCheck,
  },
  {
    step: "02",
    title: "Ingest & Index Knowledge",
    description:
      "Upload PDF, DOCX, TXT, FAQs, or crawl your site safely. TwinMind chunks clean text and stores 768-dim vectors in Neon pgvector.",
    icon: Globe,
  },
  {
    step: "03",
    title: "Configure Digital Twins",
    description:
      "Assign tone, English/Hindi languages, response boundaries, and specialized agents — then embed with one lightweight script.",
    icon: Bot,
  },
  {
    step: "04",
    title: "Automate & Measure",
    description:
      "Capture consent-first leads, approve workflow actions, inspect unanswered questions, and track real token usage and CSAT.",
    icon: BarChart3,
  },
];

const FEATURES = [
  {
    title: "SSRF-Safe Crawler",
    description:
      "Blocks localhost, private IP ranges, and cloud metadata endpoints, validates every redirect hop via DNS, and honors robots.txt.",
    icon: Lock,
  },
  {
    title: "Grounded Gemini RAG",
    description:
      "Retrieves relevant knowledge excerpts via pgvector cosine search, cites sources cleanly, and admits when context is missing.",
    icon: Sparkles,
  },
  {
    title: "Shadow-DOM Embed Widget",
    description:
      "Deploy a crisp mobile-first chatbot on WordPress, Shopify, Webflow, or React without CSS conflicts or layout shifts.",
    icon: MessageSquare,
  },
  {
    title: "Consent-First Lead Capture",
    description:
      "Scores purchase intent and captures visitor contact details only with explicit consent, ready for formula-safe CSV export.",
    icon: UserPlus,
  },
  {
    title: "Bilingual English & Hindi",
    description:
      "Auto-detects visitor language or pins replies to English or Hindi across chat, voice input, and text-to-speech playback.",
    icon: Languages,
  },
  {
    title: "Neon Enterprise Isolation",
    description:
      "Strict user- and organization-level isolation on Neon PostgreSQL, Managed Better Auth, server-side quotas, and zero exposed keys.",
    icon: ShieldCheck,
  },
];

const FAQS = [
  {
    q: "How does TwinMind AI prevent hallucinations?",
    a: "Every answer uses Retrieval-Augmented Generation (RAG) scoped strictly to your verified website and uploaded documents stored in Neon pgvector. When context is missing, the assistant clearly states so and logs the question as unanswered.",
  },
  {
    q: "Why is domain verification required before crawling?",
    a: "Only authorized owners should index a domain. You can verify via DNS TXT record, HTML meta tag, or a /.well-known/twinmind-verification.txt file.",
  },
  {
    q: "Does the chatbot work in both Hindi and English?",
    a: "Yes. Set language mode to Auto-detect (supporting English and Hindi), English only, or Hindi only. Voice input and output also support both languages in supported browsers.",
  },
  {
    q: "How are payments and usage quotas enforced?",
    a: "Stripe and Razorpay adapters verify webhooks via HMAC-SHA256 without storing card details. Limits for Digital Twins, websites, workflows, and monthly AI messages are enforced server-side.",
  },
];

const DEMO_PROMPTS = [
  "What plans does TwinMind AI offer?",
  "How does security and SSRF protection work?",
  "क्या यह हिंदी में जवाब दे सकता है?",
];

interface DemoMsg {
  role: "user" | "assistant" | "error";
  content: string;
  sources?: Array<{ title: string; url: string }>;
}

export function LandingPageClient() {
  const router = useRouter();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [analyzerUrl, setAnalyzerUrl] = useState("");
  const [analyzerError, setAnalyzerError] = useState("");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const [demoInput, setDemoInput] = useState("");
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoMessages, setDemoMessages] = useState<DemoMsg[]>([
    {
      role: "assistant",
      content:
        "Hello! Ask me about TwinMind AI's Digital Twins, security, pricing, or English/Hindi support. Responses are generated live via Gemini RAG.",
    },
  ]);

  function handleAnalyzeSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAnalyzerError("");
    const raw = analyzerUrl.trim();
    if (!raw) {
      setAnalyzerError("Please enter your website URL to get started.");
      return;
    }
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        setAnalyzerError("Enter a valid http:// or https:// URL.");
        return;
      }
      if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
        setAnalyzerError("Localhost addresses cannot be scanned. Use a public domain.");
        return;
      }
      router.push(`/signup?url=${encodeURIComponent(parsed.origin)}`);
    } catch {
      setAnalyzerError("Please enter a valid domain name (e.g., https://yourbusiness.com).");
    }
  }

  async function sendDemoMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || demoLoading) return;
    setDemoInput("");
    setDemoMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setDemoLoading(true);
    try {
      const res = await fetch("/api/demo/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDemoMessages((prev) => [
          ...prev,
          { role: "error", content: data.error || "Live AI demo is unavailable right now." },
        ]);
      } else {
        setDemoMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.answer, sources: data.sources || [] },
        ]);
      }
    } catch {
      setDemoMessages((prev) => [
        ...prev,
        { role: "error", content: "Network error while contacting the demo endpoint." },
      ]);
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] overflow-x-clip">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-[var(--line)] bg-[var(--surface)]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo />

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--ink-secondary)]">
            <a href="#how-it-works" className="hover:text-[var(--ink)] transition-colors">
              How It Works
            </a>
            <a href="#features" className="hover:text-[var(--ink)] transition-colors">
              Platform
            </a>
            <a href="#agents" className="hover:text-[var(--ink)] transition-colors">
              AI Workforce
            </a>
            <a href="#demo" className="hover:text-[var(--ink)] transition-colors">
              Live Demo
            </a>
            <a href="#pricing" className="hover:text-[var(--ink)] transition-colors">
              Pricing
            </a>
            <a href="#faq" className="hover:text-[var(--ink)] transition-colors">
              FAQ
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="sm" asChild>
              <Link href="/login">Sign In</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/signup">
                Get Started <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>

          <div className="flex md:hidden items-center gap-1">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileMenu((prev) => !prev)}
              className="rounded-lg p-2 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
              aria-label="Toggle menu"
            >
              {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenu && (
          <div className="md:hidden border-t border-[var(--line)] bg-[var(--surface)] px-4 py-4 space-y-3">
            {["#how-it-works", "#features", "#agents", "#demo", "#pricing", "#faq"].map((href) => (
              <a
                key={href}
                href={href}
                onClick={() => setMobileMenu(false)}
                className="block py-1.5 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] capitalize"
              >
                {href.replace("#", "").replace("-", " ")}
              </a>
            ))}
            <div className="flex flex-col gap-2 pt-3 border-t border-[var(--line)]">
              <Button variant="outline" asChild className="w-full">
                <Link href="/login">Sign In</Link>
              </Button>
              <Button asChild className="w-full">
                <Link href="/signup">Get Started Free</Link>
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative bg-editorial-grid border-b border-[var(--line)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--accent)_9%,transparent),transparent_68%)]"
        />
        <div className="relative mx-auto max-w-5xl px-4 pt-20 pb-24 sm:px-6 lg:px-8 lg:pt-28 lg:pb-28 text-center">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--teal)]/25 bg-[var(--teal-soft)] px-3.5 py-1 text-xs font-medium text-[var(--teal-ink)] mb-6"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--teal)]" />
            Your Business. Your AI Workforce. One Intelligent Platform.
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.04 }}
            className="mx-auto max-w-4xl text-4xl sm:text-5xl lg:text-[58px] font-bold tracking-tight text-[var(--ink)] leading-[1.08]"
          >
            Build an AI workforce grounded in{" "}
            <span className="text-[var(--accent)]">your real business.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 }}
            className="mx-auto mt-6 max-w-2xl text-base sm:text-lg text-[var(--ink-secondary)] leading-relaxed"
          >
            Create Digital Twins, coordinate 7 specialized AI agents, ingest documents and websites into Neon pgvector, capture consent-first leads, and run human-approved automations from one calm workspace.
          </motion.p>

          {/* URL Analyzer Form */}
          <motion.form
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.12 }}
            onSubmit={handleAnalyzeSubmit}
            className="mx-auto mt-10 max-w-xl"
          >
            <div className="flex flex-col sm:flex-row gap-2 rounded-2xl border border-[var(--line-strong)] bg-[var(--surface)] p-2 shadow-[var(--shadow-card)]">
              <div className="relative flex-1">
                <Globe className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-muted)]" />
                <Input
                  value={analyzerUrl}
                  onChange={(e) => setAnalyzerUrl(e.target.value)}
                  placeholder="https://yourbusiness.com"
                  className="border-0 shadow-none pl-9 focus-visible:ring-0"
                  aria-label="Business website URL"
                />
              </div>
              <Button type="submit" size="lg" className="shrink-0">
                Create Digital Twin <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
            {analyzerError && (
              <p className="mt-2.5 text-xs text-[var(--danger)] font-medium">{analyzerError}</p>
            )}
            <p className="mt-3 text-xs text-[var(--ink-muted)]">
              Domain ownership verified before full crawling · Free plan available · No credit card required
            </p>
          </motion.form>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <Badge variant="secondary" className="mb-3">How It Works</Badge>
          <h2 className="text-3xl sm:text-4xl font-bold text-[var(--ink)] tracking-tight">
            From raw business knowledge to live operations in four steps
          </h2>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.step} className="hover:border-[var(--line-strong)] transition-colors">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                      {item.step}
                    </span>
                  </div>
                  <CardTitle className="text-base">{item.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                    {item.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Platform Features */}
      <section id="features" className="border-y border-[var(--line)] bg-[var(--surface-subtle)]/55">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Badge variant="teal" className="mb-3">Built for Production</Badge>
            <h2 className="text-3xl sm:text-4xl font-bold text-[var(--ink)] tracking-tight">
              Security, accuracy, and control at every layer
            </h2>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <Card key={feat.title}>
                  <CardHeader>
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-subtle)] border border-[var(--line)] text-[var(--teal-ink)] mb-2">
                      <Icon className="h-5 w-5" />
                    </span>
                    <CardTitle>{feat.title}</CardTitle>
                    <CardDescription>{feat.description}</CardDescription>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7 Specialized AI Agents */}
      <section id="agents" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <Badge className="mb-3">Multi-Agent Workforce</Badge>
          <h2 className="text-3xl sm:text-4xl font-bold text-[var(--ink)] tracking-tight">
            Seven specialized agents with least-privilege permissions
          </h2>
          <p className="mt-3 text-sm text-[var(--ink-secondary)]">
            Every agent requires explicit human approval before executing sensitive external actions.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {AGENT_LIST.map((agent) => (
            <Card key={agent.type} className="hover:border-[var(--accent)]/40 transition-colors">
              <CardHeader className="pb-2">
                <Badge variant="outline" className="w-fit capitalize text-[10px]">
                  {agent.type} Agent
                </Badge>
                <CardTitle className="text-[15px] pt-1">{agent.name}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  {agent.description}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Live Gemini Demo */}
      <section id="demo" className="border-y border-[var(--line)] bg-[var(--surface-subtle)]/55">
        <div className="mx-auto max-w-4xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="text-center max-w-xl mx-auto mb-10">
            <Badge variant="teal" className="mb-3">Live Gemini RAG Demo</Badge>
            <h2 className="text-3xl font-bold text-[var(--ink)] tracking-tight">
              Try a grounded conversation right now
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Responses come directly from the live Gemini API with product citations — never scripted mocks.
            </p>
          </div>

          <Card className="overflow-hidden">
            <div className="border-b border-[var(--line)] bg-[var(--surface-subtle)]/60 px-5 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-secondary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--teal)]" />
                TwinMind Product Twin
              </div>
              <Badge variant="outline" className="text-[10px]">EN / HI</Badge>
            </div>

            <div className="p-5 space-y-4 max-h-80 overflow-y-auto bg-[var(--canvas)]/50">
              {demoMessages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-[var(--accent)] text-white"
                        : msg.role === "error"
                        ? "bg-[var(--warning-soft)] border border-[var(--warning)]/25 text-[var(--warning)]"
                        : "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)] shadow-sm"
                    }`}
                  >
                    {msg.role === "error" && (
                      <AlertCircle className="inline h-3.5 w-3.5 mr-1.5 -mt-0.5" />
                    )}
                    <span className="whitespace-pre-wrap">{msg.content}</span>
                  </div>
                </div>
              ))}
              {demoLoading && (
                <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Generating grounded answer…
                </div>
              )}
            </div>

            <div className="border-t border-[var(--line)] p-4 bg-[var(--surface)] space-y-3">
              <div className="flex flex-wrap gap-2">
                {DEMO_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => sendDemoMessage(p)}
                    className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-1 text-xs text-[var(--ink-secondary)] hover:border-[var(--accent)]/40 hover:text-[var(--ink)] transition-colors cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendDemoMessage(demoInput);
                }}
                className="flex gap-2"
              >
                <Input
                  value={demoInput}
                  onChange={(e) => setDemoInput(e.target.value)}
                  placeholder="Ask about pricing, security, or Hindi support..."
                  disabled={demoLoading}
                />
                <Button type="submit" disabled={demoLoading || !demoInput.trim()}>
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </div>
          </Card>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <Badge className="mb-3">Transparent Pricing</Badge>
          <h2 className="text-3xl sm:text-4xl font-bold text-[var(--ink)] tracking-tight">
            Plans built to grow with your workforce
          </h2>
          <p className="mt-3 text-sm text-[var(--ink-secondary)]">
            Stripe and Razorpay webhook-verified billing with server-side usage limits.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {PLAN_LIST.map((plan) => {
            const featured = plan.id === "pro";
            return (
              <Card
                key={plan.id}
                className={
                  featured
                    ? "relative border-[var(--accent)] ring-1 ring-[var(--accent)]/20"
                    : ""
                }
              >
                {featured && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-[var(--accent)] text-white border-transparent">
                      Most Popular
                    </Badge>
                  </div>
                )}
                <CardHeader>
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                  <CardDescription className="text-xs min-h-[32px]">{plan.tagline}</CardDescription>
                  <div className="pt-3 flex items-baseline gap-1 tabular-nums">
                    <span className="text-3xl font-bold text-[var(--ink)]">
                      ${plan.priceUsdMonthly}
                    </span>
                    <span className="text-xs text-[var(--ink-muted)]">/mo</span>
                  </div>
                  {plan.priceInrMonthly > 0 && (
                    <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                      ₹{plan.priceInrMonthly.toLocaleString("en-IN")}/mo via Razorpay
                    </p>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2 text-xs text-[var(--ink-secondary)]">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 text-[var(--teal-ink)] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    asChild
                    variant={featured ? "default" : "outline"}
                    size="sm"
                    className="w-full"
                  >
                    <Link href={`/signup?plan=${plan.id}`}>
                      {plan.id === "free" ? "Start Free" : `Choose ${plan.name}`}
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center mb-10">
          <Badge variant="secondary" className="mb-3">FAQ</Badge>
          <h2 className="text-3xl font-bold text-[var(--ink)] tracking-tight">
            Frequently asked questions
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)]/50 transition-colors cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-[var(--ink-muted)] shrink-0 transition-transform duration-200 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-[var(--ink-secondary)] leading-relaxed border-t border-[var(--line)] pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--line)] bg-[var(--surface)]">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <BrandLogo />
            <p className="text-xs text-[var(--ink-muted)]">
              Built with Next.js, Neon PostgreSQL (pgvector), Drizzle ORM, and Google Gemini API.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[var(--ink-secondary)]">
            <Link href="/login" className="hover:text-[var(--ink)]">Sign In</Link>
            <Link href="/signup" className="hover:text-[var(--ink)]">Get Started</Link>
            <Link href="/privacy" className="hover:text-[var(--ink)]">Privacy</Link>
            <Link href="/terms" className="hover:text-[var(--ink)]">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
