"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Alert } from "@/components/ui/alert";
import type { Chatbot, Website } from "@/lib/types/database";

const INSTALL_PLATFORMS = ["HTML", "Next.js", "WordPress", "Shopify", "Webflow"] as const;

type FormState = {
  website_id: string;
  name: string;
  business_name: string;
  welcome_message: string;
  primary_color: string;
  icon: "sparkles" | "bot" | "message-circle" | "brain" | "zap" | "help-circle";
  position: "bottom-right" | "bottom-left";
  language: "auto" | "en" | "hi";
  tone: "professional" | "friendly" | "concise" | "technical";
  suggested_questions_text: string;
  human_support_contact: string;
  lead_capture_enabled: boolean;
  consent_text: string;
  allowed_origins_text: string;
  is_active: boolean;
};

const DEFAULT_FORM: FormState = {
  website_id: "",
  name: "AI Assistant",
  business_name: "",
  welcome_message: "Hi! Ask me anything about our products, services, or policies.",
  primary_color: "#2563eb",
  icon: "sparkles",
  position: "bottom-right",
  language: "auto",
  tone: "professional",
  suggested_questions_text: "What services do you offer?\nHow can I contact support?",
  human_support_contact: "",
  lead_capture_enabled: true,
  consent_text:
    "I agree to share my contact details so this business can respond to my enquiry.",
  allowed_origins_text: "",
  is_active: true,
};

export default function ChatbotsPage() {
  const [websites, setWebsites] = useState<Website[]>([]);
  const [chatbots, setChatbots] = useState<Chatbot[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [platform, setPlatform] = useState<(typeof INSTALL_PLATFORMS)[number]>("HTML");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadAll() {
    const [wRes, bRes] = await Promise.all([fetch("/api/websites"), fetch("/api/chatbots")]);
    const wJson = await wRes.json();
    const bJson = await bRes.json();
    const wList = (wJson.websites || []) as Website[];
    const bList = (bJson.chatbots || []) as Chatbot[];
    setWebsites(wList);
    setChatbots(bList);

    if (bList.length > 0 && !selectedId) {
      loadIntoForm(bList[0]);
    } else if (wList.length > 0 && !form.website_id) {
      setForm((prev) => ({
        ...prev,
        website_id: wList[0].id,
        business_name: prev.business_name || wList[0].display_name,
        allowed_origins_text: prev.allowed_origins_text || wList[0].normalized_origin,
      }));
    }
  }

  function loadIntoForm(bot: Chatbot) {
    setSelectedId(bot.id);
    setForm({
      website_id: bot.website_id,
      name: bot.name,
      business_name: bot.business_name,
      welcome_message: bot.welcome_message,
      primary_color: bot.primary_color,
      icon: bot.icon as FormState["icon"],
      position: bot.position,
      language: bot.language,
      tone: bot.tone,
      suggested_questions_text: (bot.suggested_questions || []).join("\n"),
      human_support_contact: bot.human_support_contact || "",
      lead_capture_enabled: bot.lead_capture_enabled,
      consent_text: bot.consent_text,
      allowed_origins_text: (bot.allowed_origins || []).join("\n"),
      is_active: bot.is_active,
    });
  }

  useEffect(() => {
    loadAll()
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startNewBot() {
    setSelectedId(null);
    setError("");
    setNotice("");
    setForm({
      ...DEFAULT_FORM,
      website_id: websites[0]?.id || "",
      business_name: websites[0]?.display_name || "",
      allowed_origins_text: websites[0]?.normalized_origin || "",
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const payload = {
        website_id: form.website_id,
        name: form.name,
        business_name: form.business_name,
        welcome_message: form.welcome_message,
        primary_color: form.primary_color,
        icon: form.icon,
        position: form.position,
        language: form.language,
        tone: form.tone,
        suggested_questions: form.suggested_questions_text
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 6),
        human_support_contact: form.human_support_contact,
        lead_capture_enabled: form.lead_capture_enabled,
        consent_text: form.consent_text,
        allowed_origins: form.allowed_origins_text
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10),
        is_active: form.is_active,
      };

      const res = await fetch(selectedId ? `/api/chatbots/${selectedId}` : "/api/chatbots", {
        method: selectedId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not save chatbot.");
        return;
      }
      setNotice(selectedId ? "Chatbot settings updated." : "Chatbot created and ready to embed!");
      const saved = json.chatbot as Chatbot;
      setSelectedId(saved.id);
      await loadAll();
    } catch {
      setError("Network error while saving chatbot.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this chatbot and its conversation history?")) return;
    const res = await fetch(`/api/chatbots/${id}`, { method: "DELETE" });
    if (res.ok) {
      setChatbots((prev) => prev.filter((b) => b.id !== id));
      if (selectedId === id) startNewBot();
    }
  }

  const activeBot = chatbots.find((b) => b.id === selectedId) || null;
  const appUrl =
    typeof window !== "undefined" ? window.location.origin : "https://your-app.vercel.app";
  const embedScript = activeBot
    ? `<script\n  src="${appUrl}/widget.js"\n  data-bot-id="${activeBot.public_bot_id}"\n  async\n></script>`
    : "";

  const installGuide: Record<(typeof INSTALL_PLATFORMS)[number], string> = {
    HTML: `Paste the script right before the closing </body> tag on your website.`,
    "Next.js": `Add <Script src="${appUrl}/widget.js" data-bot-id="${activeBot?.public_bot_id || "BOT_ID"}" strategy="afterInteractive" /> inside app/layout.tsx using next/script.`,
    WordPress: `In Appearance → Theme File Editor (or a Header & Footer Scripts plugin), paste the embed snippet in the footer section and save.`,
    Shopify: `Go to Online Store → Themes → Edit code → layout/theme.liquid and paste the snippet just before </body>.`,
    Webflow: `Open Project Settings → Custom Code → Footer Code, paste the snippet, save changes, and publish your site.`,
  };

  const suggestedPreview = form.suggested_questions_text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            AI Chatbot Builder
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Customize appearance, tone, English/Hindi language, consent-first lead capture, and embed snippets.
          </p>
        </div>
        <Button onClick={startNewBot} variant="secondary">
          <Plus className="h-4 w-4" /> New Chatbot
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </Alert>
      )}
      {notice && (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </Alert>
      )}

      {/* Existing chatbots selector */}
      {!loading && chatbots.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {chatbots.map((bot) => (
            <button
              key={bot.id}
              type="button"
              onClick={() => loadIntoForm(bot)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm cursor-pointer transition-colors ${
                selectedId === bot.id
                  ? "border-blue-500 bg-blue-600/20 text-white"
                  : "border-slate-800 bg-[#0b1326] text-slate-300 hover:border-slate-700"
              }`}
            >
              <Bot className="h-4 w-4 text-sky-400" />
              {bot.name}
              <Badge variant={bot.is_active ? "success" : "secondary"}>
                {bot.is_active ? "Live" : "Paused"}
              </Badge>
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Form */}
        <Card className="lg:col-span-7 glass-card">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>{selectedId ? "Edit Chatbot" : "Create Chatbot"}</CardTitle>
              <CardDescription>
                {activeBot ? `Public ID: ${activeBot.public_bot_id}` : "Connect a website to generate a unique bot ID"}
              </CardDescription>
            </div>
            {selectedId && (
              <Button variant="ghost" size="icon" onClick={() => handleDelete(selectedId)}>
                <Trash2 className="h-4 w-4 text-red-400" />
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Connected Website</Label>
                  <select
                    value={form.website_id}
                    onChange={(e) => setForm({ ...form, website_id: e.target.value })}
                    required
                    className="h-10 w-full rounded-xl border border-slate-700 bg-[#070e1f] px-3 text-sm text-slate-100"
                  >
                    <option value="">Select website…</option>
                    {websites.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.display_name} ({w.hostname})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Chatbot Name</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Business Name</Label>
                  <Input
                    value={form.business_name}
                    onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Primary Color (Pro+ custom branding)</Label>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={form.primary_color}
                      onChange={(e) => setForm({ ...form, primary_color: e.target.value })}
                      className="h-10 w-12 rounded-lg border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <Input
                      value={form.primary_color}
                      onChange={(e) => setForm({ ...form, primary_color: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Welcome Message</Label>
                <Input
                  value={form.welcome_message}
                  onChange={(e) => setForm({ ...form, welcome_message: e.target.value })}
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-1.5">
                  <Label>Icon</Label>
                  <select
                    value={form.icon}
                    onChange={(e) => setForm({ ...form, icon: e.target.value as FormState["icon"] })}
                    className="h-10 w-full rounded-xl border border-slate-700 bg-[#070e1f] px-3 text-xs text-slate-100"
                  >
                    <option value="sparkles">Sparkles</option>
                    <option value="bot">Robot</option>
                    <option value="message-circle">Bubble</option>
                    <option value="brain">Brain</option>
                    <option value="zap">Bolt</option>
                    <option value="help-circle">Help</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Position</Label>
                  <select
                    value={form.position}
                    onChange={(e) =>
                      setForm({ ...form, position: e.target.value as FormState["position"] })
                    }
                    className="h-10 w-full rounded-xl border border-slate-700 bg-[#070e1f] px-3 text-xs text-slate-100"
                  >
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Language</Label>
                  <select
                    value={form.language}
                    onChange={(e) =>
                      setForm({ ...form, language: e.target.value as FormState["language"] })
                    }
                    className="h-10 w-full rounded-xl border border-slate-700 bg-[#070e1f] px-3 text-xs text-slate-100"
                  >
                    <option value="auto">Auto (EN + HI)</option>
                    <option value="en">English</option>
                    <option value="hi">Hindi</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Response Tone</Label>
                  <select
                    value={form.tone}
                    onChange={(e) => setForm({ ...form, tone: e.target.value as FormState["tone"] })}
                    className="h-10 w-full rounded-xl border border-slate-700 bg-[#070e1f] px-3 text-xs text-slate-100"
                  >
                    <option value="professional">Professional</option>
                    <option value="friendly">Friendly</option>
                    <option value="concise">Concise</option>
                    <option value="technical">Technical</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Suggested Questions (one per line, max 6)</Label>
                <Textarea
                  value={form.suggested_questions_text}
                  onChange={(e) => setForm({ ...form, suggested_questions_text: e.target.value })}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Human Support Contact</Label>
                  <Input
                    value={form.human_support_contact}
                    onChange={(e) => setForm({ ...form, human_support_contact: e.target.value })}
                    placeholder="support@yourbusiness.com"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Allowed Origins (one per line)</Label>
                  <Input
                    value={form.allowed_origins_text}
                    onChange={(e) => setForm({ ...form, allowed_origins_text: e.target.value })}
                    placeholder="https://yourbusiness.com"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <div>
                  <p className="text-sm font-medium text-white">Enable Lead Capture</p>
                  <p className="text-xs text-slate-400">Requires explicit visitor consent before submission</p>
                </div>
                <Switch
                  checked={form.lead_capture_enabled}
                  onCheckedChange={(v) => setForm({ ...form, lead_capture_enabled: v })}
                />
              </div>

              {form.lead_capture_enabled && (
                <div className="space-y-1.5">
                  <Label>Consent Notice Text</Label>
                  <Textarea
                    rows={2}
                    value={form.consent_text}
                    onChange={(e) => setForm({ ...form, consent_text: e.target.value })}
                  />
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <div>
                  <p className="text-sm font-medium text-white">Chatbot Active</p>
                  <p className="text-xs text-slate-400">Pause to temporarily disable public embed responses</p>
                </div>
                <Switch
                  checked={form.is_active}
                  onCheckedChange={(v) => setForm({ ...form, is_active: v })}
                />
              </div>

              <Button type="submit" disabled={saving || !form.website_id} className="w-full sm:w-auto">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {selectedId ? "Save Changes" : "Create Chatbot"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Live Preview + Embed Snippet */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="overflow-hidden border-slate-700/80">
            <CardHeader className="py-3 px-4 border-b border-slate-800 flex flex-row items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Live Preview
              </span>
              <Badge variant="default">{form.position}</Badge>
            </CardHeader>
            <div className="p-4 bg-[#040814]">
              <div className="rounded-2xl overflow-hidden border border-slate-800 shadow-2xl">
                <div
                  className="p-4 text-white flex items-center justify-between"
                  style={{
                    background: `linear-gradient(135deg, ${form.primary_color}, #0f172a)`,
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-8 w-8 rounded-lg bg-white/15 flex items-center justify-center">
                      {form.icon === "message-circle" ? (
                        <MessageCircle className="h-4 w-4" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-bold leading-tight">{form.name || "Assistant"}</p>
                      <p className="text-[11px] opacity-85">{form.business_name || "Your Business"}</p>
                    </div>
                  </div>
                </div>
                <div className="bg-[#070d1a] p-4 space-y-3 min-h-[200px]">
                  <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-[#131f38] border border-slate-700/60 px-3.5 py-2.5 text-xs text-slate-200 leading-relaxed">
                    {form.welcome_message}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestedPreview.map((q) => (
                      <span
                        key={q}
                        className="rounded-full border border-blue-500/35 bg-blue-500/10 px-2.5 py-1 text-[11px] text-sky-200"
                      >
                        {q}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="bg-[#0b1222] border-t border-slate-800 p-2.5 flex items-center gap-2">
                  <div className="flex-1 rounded-lg bg-[#050a18] border border-slate-800 px-3 py-2 text-xs text-slate-500">
                    Type your question…
                  </div>
                  <span
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-white"
                    style={{ backgroundColor: form.primary_color }}
                  >
                    <Send className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            </div>
          </Card>

          {activeBot && (
            <Card className="glass-card">
              <CardHeader>
                <CardTitle className="text-base">Embed on Your Website</CardTitle>
                <CardDescription>Copy this snippet to install your self-hosted widget.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="relative rounded-xl bg-[#040814] border border-slate-800 p-3.5">
                  <pre className="text-xs text-sky-300 overflow-x-auto">{embedScript}</pre>
                  <Button
                    size="icon"
                    variant="secondary"
                    className="absolute top-2.5 right-2.5 h-7 w-7"
                    onClick={() => {
                      navigator.clipboard.writeText(embedScript);
                      setNotice("Embed script copied!");
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {INSTALL_PLATFORMS.map((p) => (
                      <Button
                        key={p}
                        type="button"
                        size="sm"
                        variant={platform === p ? "default" : "outline"}
                        onClick={() => setPlatform(p)}
                      >
                        {p}
                      </Button>
                    ))}
                  </div>
                  <p className="text-xs text-slate-300 rounded-xl bg-slate-900/70 p-3 leading-relaxed">
                    {installGuide[platform]}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
