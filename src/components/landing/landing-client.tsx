"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  ChevronDown,
  Globe,
  Languages,
  Lock,
  Menu,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
  AlertCircle,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { PLAN_LIST } from "@/lib/billing/plans";
import { AGENT_LIST } from "@/lib/agents/registry";

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Connect & Verify Domain",
    description:
      "Add your website URL and verify ownership via DNS TXT record, HTML meta tag, or well-known file before full scanning begins.",
    icon: ShieldCheck,
  },
  {
    step: "02",
    title: "Crawl & Build Knowledge",
    description:
      "TwinMind respects robots.txt, reads sitemaps, strips nav/footer noise, chunks clean text, and indexes pgvector embeddings.",
    icon: Globe,
  },
  {
    step: "03",
    title: "Customize & Embed",
    description:
      "Tune branding, tone, English/Hindi language mode, and lead consent text, then paste one lightweight script tag.",
    icon: Bot,
  },
  {
    step: "04",
    title: "Learn & Convert",
    description:
      "Track real visitor conversations, spot unanswered questions, capture consented leads, and run AI business insights.",
    icon: BarChart3,
  },
];

const FEATURES = [
  {
    title: "SSRF-Safe Website Scanner",
    description:
      "Blocks localhost, private IPs, and cloud metadata endpoints, re-validates every redirect via DNS, and honors robots.txt.",
    icon: Lock,
  },
  {
    title: "Grounded Gemini RAG Engine",
    description:
      "Retrieves matching website chunks via pgvector cosine search, cites source pages, and clearly admits when info is unavailable.",
    icon: Sparkles,
  },
  {
    title: "Shadow-DOM Embed Widget",
    description:
      "One script tag mounts a mobile-first chat widget isolated from your site CSS with persistent sessions and source links.",
    icon: MessageSquare,
  },
  {
    title: "Consent-First Lead Capture",
    description:
      "Collect name, email, optional phone, and enquiry inside chat only after explicit visitor consent, then export safely to CSV.",
    icon: UserPlus,
  },
  {
    title: "English & Hindi Support",
    description:
      "Auto-detects visitor language or pins responses to English or Hindi while preserving multi-turn follow-up context.",
    icon: Languages,
  },
  {
    title: "Row Level Security Isolation",
    description:
      "Strict Neon PostgreSQL user & organization isolation, Managed Better Auth, backend quota checks, and zero exposed API keys.",
    icon: ShieldCheck,
  },
];

const FAQS = [
  {
    q: "How does TwinMind AI prevent the chatbot from making up answers?",
    a: "Every answer uses Retrieval-Augmented Generation (RAG) scoped strictly to your verified website's vector chunks. If no relevant context exists, the assistant explicitly states it does not have enough information and marks the question unanswered in your dashboard.",
  },
  {
    q: "Why do I need to verify website ownership before scanning?",
    a: "To ensure only authorized site owners can crawl and index a domain. You can verify ownership using a DNS TXT record, an HTML meta tag, or a file at /.well-known/twinmind-verification.txt.",
  },
  {
    q: "Does the widget work on WordPress, Shopify, Webflow, and React?",
    a: "Yes. Paste a single <script> tag with your unique data-bot-id. The widget renders inside a Shadow DOM so it works cleanly across platforms without CSS conflicts.",
  },
  {
    q: "Can it answer visitors in Hindi as well as English?",
    a: "Yes. You can set your chatbot language to Auto-detect (supporting both English and Hindi), English only, or Hindi only.",
  },
  {
    q: "How are payments and plan limits handled?",
    a: "Stripe and Razorpay test-mode adapters handle billing without storing card details. Website counts, chatbot counts, auto-rescans, and monthly AI message quotas are enforced strictly on the server.",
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
        "Hi! Ask me about TwinMind AI's scanner, security, pricing, or Hindi/English support. Responses are generated live via Gemini RAG when GEMINI_API_KEY is configured.",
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
      setAnalyzerError("Please enter a valid domain name (for example, https://yourbusiness.com).");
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
          {
            role: "error",
            content:
              data.error ||
              "Live AI demo is unavailable right now. Please try again later.",
          },
        ]);
      } else {
        setDemoMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.answer,
            sources: data.sources || [],
          },
        ]);
      }
    } catch {
      setDemoMessages((prev) => [
        ...prev,
        {
          role: "error",
          content: "Network error while contacting the demo endpoint.",
        },
      ]);
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#050a18] text-slate-100 overflow-x-clip">
      {/* 1. Navigation Bar */}
      <header className="sticky top-0 z-50 border-b border-slate-800/70 bg-[#050a18]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo />

          <nav className="hidden md:flex items-center gap-7 text-sm text-slate-300">
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#demo" className="hover:text-white transition-colors">
              Live Demo
            </a>
            <a href="#pricing" className="hover:text-white transition-colors">
              Pricing
            </a>
            <a href="#faq" className="hover:text-white transition-colors">
              FAQ
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <Button variant="ghost" asChild>
              <Link href="/login">Sign In</Link>
            </Button>
            <Button asChild>
              <Link href="/signup">
                Create Your Digital Twin
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>

          <button
            type="button"
            className="md:hidden rounded-lg p-2 text-slate-300 hover:bg-slate-800"
            onClick={() => setMobileMenu((v) => !v)}
            aria-label="Toggle menu"
          >
            {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenu && (
          <div className="md:hidden border-t border-slate-800 bg-[#070e1f] px-4 py-4 space-y-3">
            <a href="#how-it-works" onClick={() => setMobileMenu(false)} className="block py-1.5 text-slate-300">
              How It Works
            </a>
            <a href="#features" onClick={() => setMobileMenu(false)} className="block py-1.5 text-slate-300">
              Features
            </a>
            <a href="#demo" onClick={() => setMobileMenu(false)} className="block py-1.5 text-slate-300">
              Live Demo
            </a>
            <a href="#pricing" onClick={() => setMobileMenu(false)} className="block py-1.5 text-slate-300">
              Pricing
            </a>
            <a href="#faq" onClick={() => setMobileMenu(false)} className="block py-1.5 text-slate-300">
              FAQ
            </a>
            <div className="flex flex-col gap-2 pt-2 border-t border-slate-800">
              <Button variant="outline" asChild className="w-full">
                <Link href="/login">Sign In</Link>
              </Button>
              <Button asChild className="w-full">
                <Link href="/signup">Create Your Digital Twin</Link>
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* 2. Hero Section + 3. Website URL Analyzer */}
      <section className="relative bg-grid-pattern">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.28),transparent_65%)]"
        />
        <div className="relative mx-auto max-w-7xl px-4 pt-20 pb-24 sm:px-6 lg:px-8 lg:pt-28 lg:pb-28 text-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-4 py-1.5 text-xs font-medium text-sky-300 mb-6"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Your Business. Your AI Workforce. One Intelligent Platform.
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.05 }}
            className="mx-auto max-w-4xl text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.08]"
          >
            Your Business. Your{" "}
            <span className="bg-gradient-to-r from-sky-400 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
              AI Workforce.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12 }}
            className="mx-auto mt-6 max-w-2xl text-base sm:text-lg text-slate-300 leading-relaxed"
          >
            Transform your website into an intelligent AI assistant that understands your
            business, answers customer questions, and generates valuable insights.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.18 }}
            className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3"
          >
            <Button size="lg" asChild className="w-full sm:w-auto">
              <Link href="/signup">
                Create Your Digital Twin
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="w-full sm:w-auto">
              <a href="#how-it-works">See How It Works</a>
            </Button>
          </motion.div>

          {/* 3. Website URL Analyzer Input */}
          <motion.form
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.25 }}
            onSubmit={handleAnalyzeSubmit}
            className="mx-auto mt-12 max-w-2xl glass-card glow-blue rounded-2xl p-3"
          >
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Globe className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-sky-400" />
                <Input
                  type="text"
                  value={analyzerUrl}
                  onChange={(e) => {
                    setAnalyzerUrl(e.target.value);
                    if (analyzerError) setAnalyzerError("");
                  }}
                  placeholder="Enter your website URL (e.g. https://yourbusiness.com)"
                  className="h-12 pl-10 bg-[#050a18] border-slate-700/80 text-sm sm:text-base"
                  aria-label="Website URL to analyze"
                />
              </div>
              <Button type="submit" size="lg" className="h-12 px-6">
                Analyze Website
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
            {analyzerError ? (
              <p className="mt-2.5 text-left px-2 text-xs text-red-300 flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {analyzerError}
              </p>
            ) : (
              <p className="mt-2.5 text-xs text-slate-400">
                Ownership verification is required before full scanning. Robots.txt respected &amp; SSRF protected.
              </p>
            )}
          </motion.form>
        </div>
      </section>

      {/* 4. How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <Badge className="mb-3">How It Works</Badge>
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            From website URL to grounded AI assistant in four steps
          </h2>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.step} className="glass-card hover:border-blue-500/40 transition-colors">
                <CardHeader>
                  <div className="flex items-center justify-between mb-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 border border-blue-500/30 text-sky-400">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-bold tracking-widest text-slate-500">
                      STEP {item.step}
                    </span>
                  </div>
                  <CardTitle className="text-base">{item.title}</CardTitle>
                  <CardDescription className="text-sm leading-relaxed mt-1">
                    {item.description}
                  </CardDescription>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 5. Main Features */}
      <section id="features" className="border-y border-slate-800/70 bg-[#070d1d]/70">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <Badge className="mb-3">Platform Capabilities</Badge>
            <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
              Engineered for accuracy, security, and real business impact
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <Card key={feat.title} className="bg-[#0b1326]/80 border-slate-800/80 hover:border-sky-500/35 transition-colors">
                  <CardHeader>
                    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600/25 to-sky-500/10 border border-blue-500/30 text-sky-300">
                      <Icon className="h-5 w-5" />
                    </div>
                    <CardTitle>{feat.title}</CardTitle>
                    <CardDescription className="leading-relaxed mt-1.5">
                      {feat.description}
                    </CardDescription>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Live Chatbot Demonstration */}
      <section id="demo" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-2 items-center">
          <div>
            <Badge className="mb-3">Live Chatbot Demonstration</Badge>
            <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
              Test grounded RAG answers in real time
            </h2>
            <p className="mt-4 text-slate-300 leading-relaxed">
              This demo connects directly to <code className="text-sky-300">/api/demo/chat</code> powered by
              Google Gemini. It answers strictly from TwinMind AI&apos;s product facts and cites sources. If{" "}
              <code className="text-sky-300">GEMINI_API_KEY</code> is not configured on the server, it returns
              an honest configuration error instead of simulating a fake response.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {DEMO_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendDemoMessage(prompt)}
                  className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1.5 text-xs text-sky-200 hover:bg-blue-500/20 transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <Card className="glass-card glow-blue overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 bg-gradient-to-r from-blue-600/30 to-slate-900 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Bot className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">TwinMind Demo Assistant</p>
                  <p className="text-[11px] text-sky-300">Grounded on product knowledge</p>
                </div>
              </div>
              <Badge variant="default">Live API</Badge>
            </div>

            <div className="h-[310px] overflow-y-auto p-4 space-y-3 bg-[#060c1b]">
              {demoMessages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-blue-600 text-white rounded-br-sm"
                        : msg.role === "error"
                        ? "bg-amber-950/50 border border-amber-500/35 text-amber-200 rounded-bl-sm"
                        : "bg-[#111c36] border border-slate-700/70 text-slate-200 rounded-bl-sm"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-700/60 flex flex-wrap gap-1.5">
                        {msg.sources.map((s) => (
                          <a
                            key={s.url}
                            href={s.url}
                            className="inline-flex items-center gap-1 rounded bg-blue-500/15 px-2 py-0.5 text-[11px] text-sky-300 hover:underline"
                          >
                            {s.title}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {demoLoading && (
                <div className="flex justify-start">
                  <div className="rounded-2xl bg-[#111c36] border border-slate-700/70 px-4 py-2.5 text-sm text-slate-400 flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                    Searching knowledge base…
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendDemoMessage(demoInput);
              }}
              className="flex gap-2 border-t border-slate-800 bg-[#0b1326] p-3"
            >
              <Input
                value={demoInput}
                onChange={(e) => setDemoInput(e.target.value)}
                placeholder="Ask a question about TwinMind AI..."
                disabled={demoLoading}
              />
              <Button type="submit" size="icon" disabled={demoLoading || !demoInput.trim()}>
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </Card>
        </div>
      </section>

      {/* 7. Analytics Preview */}
      <section className="border-y border-slate-800/70 bg-[#070d1d]/70">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <Badge className="mb-3">AI Business Insights</Badge>
              <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
                Turn every chat into product intelligence
              </h2>
            </div>
            <Badge variant="warning">Illustrative layout preview — dashboard uses live DB data</Badge>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Card className="glass-card">
              <CardHeader className="pb-2">
                <CardDescription>What Visitors Ask Most</CardDescription>
                <CardTitle className="text-base">Top Intent Clustering</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-sm text-slate-300">
                <div className="flex items-center justify-between rounded-lg bg-slate-900/80 px-3 py-2">
                  <span>Shipping &amp; delivery timelines</span>
                  <span className="text-sky-400 font-medium">Intent group</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-900/80 px-3 py-2">
                  <span>Pricing &amp; enterprise tiers</span>
                  <span className="text-sky-400 font-medium">Intent group</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-900/80 px-3 py-2">
                  <span>Return &amp; refund policy</span>
                  <span className="text-sky-400 font-medium">Intent group</span>
                </div>
              </CardContent>
            </Card>

            <Card className="glass-card">
              <CardHeader className="pb-2">
                <CardDescription>Knowledge Gap Detection</CardDescription>
                <CardTitle className="text-base">Unanswered Queue</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Alert variant="warning" className="text-xs">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Every time your website lacks enough context, the question is logged so you can update your site and rescan.
                  </span>
                </Alert>
                <p className="text-xs text-slate-400">
                  Real counts, timestamps, and transcripts load directly from Neon PostgreSQL once connected.
                </p>
              </CardContent>
            </Card>

            <Card className="glass-card">
              <CardHeader className="pb-2">
                <CardDescription>Gemini Actionable Suggestions</CardDescription>
                <CardTitle className="text-base">Example Insight Format</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="rounded-xl border border-blue-500/25 bg-blue-500/10 p-4 text-sm text-sky-100 leading-relaxed">
                  &ldquo;Many visitors are asking about delivery charges. Consider making your delivery policy more visible.&rdquo;
                </div>
                <p className="mt-3 text-xs text-slate-400">
                  Generated strictly from recorded customer conversations inside your workspace.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* 8. Pricing Plans */}
      <section id="pricing" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <Badge className="mb-3">Simple Pricing</Badge>
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Plans that scale with every website you own
          </h2>
          <p className="mt-3 text-sm text-slate-400">
            Payment architecture ready for Stripe &amp; Razorpay test mode. Limits enforced server-side.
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
                    ? "relative glass-card border-blue-500/60 glow-blue"
                    : "bg-[#0b1326]/85 border-slate-800"
                }
              >
                {featured && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge variant="default" className="bg-blue-600 text-white border-blue-400">
                      Most Popular
                    </Badge>
                  </div>
                )}
                <CardHeader>
                  <CardTitle className="text-xl">{plan.name}</CardTitle>
                  <CardDescription>{plan.tagline}</CardDescription>
                  <div className="pt-4 flex items-baseline gap-1.5">
                    <span className="text-4xl font-extrabold text-white">
                      ${plan.priceUsdMonthly}
                    </span>
                    <span className="text-sm text-slate-400">/month</span>
                  </div>
                  {plan.priceInrMonthly > 0 && (
                    <p className="text-xs text-slate-500">
                      or ₹{plan.priceInrMonthly.toLocaleString("en-IN")}/month via Razorpay
                    </p>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2.5 text-sm text-slate-200">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    asChild
                    variant={featured ? "default" : "outline"}
                    className="w-full mt-4"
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

      {/* 9. Specialized AI Workforce Showcase */}
      <section className="border-y border-slate-800/70 bg-[#070d1d]/70">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <Badge className="mb-3">7 Specialized AI Agents</Badge>
            <h2 className="text-3xl font-bold text-white tracking-tight">
              An intelligent workforce built for real operations
            </h2>
            <p className="mt-3 text-sm text-slate-400">
              Every agent operates with scoped permissions and human approval gates before sensitive external actions.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {AGENT_LIST.map((agent) => (
              <Card key={agent.type} className="bg-[#0b1326]/80 border-slate-800">
                <CardContent className="pt-6 space-y-2">
                  <p className={`text-xs font-semibold uppercase tracking-wider ${agent.accent}`}>
                    {agent.type} Agent
                  </p>
                  <p className="text-base font-semibold text-white">{agent.name}</p>
                  <p className="text-xs text-slate-400 leading-relaxed">{agent.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 10. FAQ Section */}
      <section id="faq" className="mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center mb-10">
          <Badge className="mb-3">FAQ</Badge>
          <h2 className="text-3xl font-bold text-white tracking-tight">
            Frequently asked questions
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-slate-800 bg-[#0b1326]/80 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm sm:text-base font-medium text-white hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-sky-400 shrink-0 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-slate-300 leading-relaxed border-t border-slate-800/60 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 11. Footer */}
      <footer className="border-t border-slate-800/80 bg-[#040814]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <BrandLogo />
              <p className="text-sm text-slate-400 max-w-xs">
                Every Website Deserves Its Own AI Brain. Secure, grounded RAG digital twins for modern businesses.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Product</h3>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><a href="#how-it-works" className="hover:text-white">How It Works</a></li>
                <li><a href="#features" className="hover:text-white">Features</a></li>
                <li><a href="#demo" className="hover:text-white">Live Demo</a></li>
                <li><a href="#pricing" className="hover:text-white">Pricing</a></li>
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Account</h3>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><Link href="/signup" className="hover:text-white">Create Account</Link></li>
                <li><Link href="/login" className="hover:text-white">Sign In</Link></li>
                <li><Link href="/dashboard" className="hover:text-white">Dashboard</Link></li>
                <li><Link href="/dashboard/support" className="hover:text-white">Help &amp; Support</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Legal</h3>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><Link href="/privacy" className="hover:text-white">Privacy Policy</Link></li>
                <li><Link href="/terms" className="hover:text-white">Terms &amp; Conditions</Link></li>
              </ul>
            </div>
          </div>
          <div className="mt-10 border-t border-slate-800/80 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <p>&copy; {new Date().getFullYear()} TwinMind AI. All rights reserved.</p>
            <p>Built with Next.js, Neon PostgreSQL (pgvector), Drizzle ORM, and Google Gemini API.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
