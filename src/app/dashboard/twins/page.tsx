"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Cpu, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import type { DigitalTwin, Website } from "@/lib/types/database";

export default function DigitalTwinsPage() {
  const [twins, setTwins] = useState<DigitalTwin[]>([]);
  const [websites, setWebsites] = useState<Website[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [name, setName] = useState("");
  const [businessIdentity, setBusinessIdentity] = useState("");
  const [personality, setPersonality] = useState("Professional, empathetic, and accurate");
  const [instructions, setInstructions] = useState("");
  const [responseStyle, setResponseStyle] = useState<DigitalTwin["response_style"]>("professional");
  const [languagePref, setLanguagePref] = useState<DigitalTwin["language_preference"]>("auto");
  const [greeting, setGreeting] = useState("Hello! I am your AI Digital Twin. How can I help you today?");
  const [boundaries, setBoundaries] = useState(
    "Answer strictly from verified business knowledge. Do not invent prices or legal claims."
  );
  const [aiModel, setAiModel] = useState("gemini-3.1-flash-lite");
  const [selectedWebsiteIds, setSelectedWebsiteIds] = useState<string[]>([]);

  async function loadAll() {
    const [tRes, wRes] = await Promise.all([fetch("/api/twins"), fetch("/api/websites")]);
    const tJson = await tRes.json();
    const wJson = await wRes.json();
    if (!tRes.ok) throw new Error(tJson.error || "Failed to load Digital Twins.");
    setTwins(tJson.twins || []);
    setWebsites(wJson.websites || []);
  }

  useEffect(() => {
    loadAll()
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
  }, []);

  function toggleWebsite(id: string) {
    setSelectedWebsiteIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const res = await fetch("/api/twins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          business_identity: businessIdentity.trim(),
          personality: personality.trim(),
          instructions: instructions.trim(),
          response_style: responseStyle,
          language_preference: languagePref,
          greeting: greeting.trim(),
          response_boundaries: boundaries.trim(),
          ai_model: aiModel,
          temperature: 0.3,
          website_ids: selectedWebsiteIds,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not create Digital Twin.");
        return;
      }
      setName("");
      setBusinessIdentity("");
      setInstructions("");
      setSelectedWebsiteIds([]);
      setNotice("AI Digital Twin created successfully.");
      await loadAll();
    } catch {
      setError("Network error while creating Digital Twin.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this AI Digital Twin?")) return;
    const res = await fetch(`/api/twins/${id}`, { method: "DELETE" });
    if (res.ok) {
      setTwins((prev) => prev.filter((t) => t.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
            AI Digital Twins
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Create specialized business twins with custom personality, boundaries, languages, and connected knowledge sources.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/dashboard/playground">
            <Sparkles className="h-4 w-4" /> Test in AI Playground
          </Link>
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

      <Card className="glass-card border-[var(--accent)]/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-[var(--accent)]" /> Create New AI Digital Twin
          </CardTitle>
          <CardDescription>
            Connect websites, documents, FAQs, and custom guardrails for accurate grounded answers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Twin Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Acme Sales Twin"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>AI Model (Gemini Provider)</Label>
                <select
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
                >
                  <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Recommended / Fast)</option>
                  <option value="gemini-3.5-flash">gemini-3.5-flash (Balanced)</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro (Complex Reasoning)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Response Style</Label>
                <select
                  value={responseStyle}
                  onChange={(e) => setResponseStyle(e.target.value as DigitalTwin["response_style"])}
                  className="h-10 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
                >
                  <option value="professional">Professional</option>
                  <option value="friendly">Friendly</option>
                  <option value="concise">Concise</option>
                  <option value="technical">Technical</option>
                  <option value="persuasive">Persuasive (Sales)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Language Preference</Label>
                <select
                  value={languagePref}
                  onChange={(e) => setLanguagePref(e.target.value as DigitalTwin["language_preference"])}
                  className="h-10 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
                >
                  <option value="auto">Auto (English &amp; Hindi)</option>
                  <option value="en">English</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Business Identity</Label>
                <Textarea
                  rows={2}
                  value={businessIdentity}
                  onChange={(e) => setBusinessIdentity(e.target.value)}
                  placeholder="Describe your company, target audience, and offerings..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Personality &amp; Tone</Label>
                <Textarea
                  rows={2}
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Custom Instructions</Label>
                <Textarea
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Step-by-step instructions for answering customer questions..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Response Boundaries</Label>
                <Textarea
                  rows={2}
                  value={boundaries}
                  onChange={(e) => setBoundaries(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Custom Greeting</Label>
              <Input value={greeting} onChange={(e) => setGreeting(e.target.value)} />
            </div>

            {websites.length > 0 && (
              <div className="space-y-2">
                <Label>Connect Verified Websites</Label>
                <div className="flex flex-wrap gap-2">
                  {websites.map((w) => {
                    const selected = selectedWebsiteIds.includes(w.id);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => toggleWebsite(w.id)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                          selected
                            ? "border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                            : "border-[var(--line-strong)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:border-[var(--line-strong)]"
                        }`}
                      >
                        {w.display_name} ({w.hostname})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <Button type="submit" disabled={saving || !name.trim()}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cpu className="h-4 w-4" />}
              Create Digital Twin
            </Button>
          </form>
        </CardContent>
      </Card>

      {loading ? (
        <p className="text-sm text-[var(--ink-secondary)]">Loading Digital Twins…</p>
      ) : twins.length === 0 ? (
        <Card className="border-dashed border-[var(--line-strong)]">
          <CardContent className="py-10 text-center text-sm text-[var(--ink-secondary)] space-y-2">
            <Cpu className="h-8 w-8 mx-auto text-[var(--ink-muted)]" />
            <p className="font-medium text-[var(--ink)]">No AI Digital Twins created yet</p>
            <p className="text-xs">Use the form above to configure your first intelligent business twin.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {twins.map((twin) => (
            <Card key={twin.id} className="glass-card">
              <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">{twin.name}</CardTitle>
                  <CardDescription className="mt-1">
                    {twin.ai_model} · {twin.response_style} · {twin.language_preference.toUpperCase()}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant={twin.is_active ? "success" : "secondary"}>
                    {twin.is_active ? "Active" : "Paused"}
                  </Badge>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => handleDelete(twin.id)}
                    aria-label="Delete twin"
                  >
                    <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-[var(--ink-secondary)]">
                {twin.business_identity && <p className="line-clamp-2">{twin.business_identity}</p>}
                <p className="text-[var(--ink-secondary)]">
                  Greeting: <span className="text-[var(--ink)]">&ldquo;{twin.greeting}&rdquo;</span>
                </p>
                <div className="flex items-center justify-between pt-2 border-t border-[var(--line)]">
                  <span className="text-[var(--ink-muted)]">
                    {twin.website_ids?.length || 0} connected website(s)
                  </span>
                  <Link
                    href={`/dashboard/playground?twinId=${twin.id}`}
                    className="text-[var(--accent)] font-medium hover:underline"
                  >
                    Chat with Twin →
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
