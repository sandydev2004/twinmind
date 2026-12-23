"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Download,
  ExternalLink,
  MessageSquare,
  Search,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { formatRelativeDate } from "@/lib/utils";
import type { Conversation, Message } from "@/lib/types/database";

function ConversationsInner() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get("id");

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [search, setSearch] = useState("");
  const [unansweredOnly, setUnansweredOnly] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadConversations() {
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (unansweredOnly) params.set("unanswered", "true");
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);

    const res = await fetch(`/api/conversations?${params.toString()}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load conversations.");
    const list = (json.conversations || []) as Conversation[];
    setConversations(list);
    if (initialId) {
      const found = list.find((c) => c.id === initialId);
      if (found) openConversation(found);
    }
  }

  async function openConversation(conv: Conversation) {
    setSelected(conv);
    const res = await fetch(`/api/conversations/${conv.id}`);
    const json = await res.json();
    if (res.ok) setMessages(json.messages || []);
  }

  useEffect(() => {
    loadConversations()
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this conversation permanently?")) return;
    const res = await fetch(`/api/conversations/${id}`, { method: "DELETE" });
    if (res.ok) {
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (selected?.id === id) {
        setSelected(null);
        setMessages([]);
      }
    }
  }

  function exportCsv() {
    const params = new URLSearchParams({ format: "csv" });
    if (search.trim()) params.set("q", search.trim());
    if (unansweredOnly) params.set("unanswered", "true");
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    window.location.href = `/api/conversations?${params.toString()}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">Conversations</h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Inspect full chat transcripts, filter unanswered questions, export CSV reports, and manage retention.
          </p>
        </div>
        <Button variant="outline" onClick={exportCsv}>
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      {/* Filters */}
      <div className="grid gap-3 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-muted)]" />
          <Input
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations..."
          />
        </div>
        <Input type="date" className="md:col-span-2" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        <Input type="date" className="md:col-span-2" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        <label className="md:col-span-2 flex items-center gap-2 text-xs text-[var(--ink-secondary)] px-2">
          <input
            type="checkbox"
            checked={unansweredOnly}
            onChange={(e) => setUnansweredOnly(e.target.checked)}
            className="accent-blue-600"
          />
          Unanswered only
        </label>
        <Button className="md:col-span-2" variant="secondary" onClick={() => loadConversations().catch(() => {})}>
          Apply Filters
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">History ({conversations.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[540px] overflow-y-auto">
            {loading ? (
              <p className="text-sm text-[var(--ink-secondary)]">Loading…</p>
            ) : conversations.length === 0 ? (
              <div className="py-10 text-center text-sm text-[var(--ink-secondary)] space-y-2">
                <MessageSquare className="h-7 w-7 mx-auto text-slate-600" />
                <p>No conversations match your filter.</p>
              </div>
            ) : (
              conversations.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => openConversation(conv)}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                    selected?.id === conv.id
                      ? "border-[var(--accent)]/30 bg-[var(--accent)]/15"
                      : "border-[var(--line)] bg-[var(--surface-subtle)] hover:border-[var(--line-strong)]"
                  }`}
                >
                  <p className="truncate text-sm font-medium text-[var(--ink)]">
                    {conv.title || "Visitor conversation"}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-[var(--ink-secondary)]">
                    <span>{conv.message_count} msgs</span>
                    <span>· {formatRelativeDate(conv.last_message_at)}</span>
                    {conv.has_unanswered && <Badge variant="warning">Unanswered</Badge>}
                    {conv.lead_captured && <Badge variant="success">Lead</Badge>}
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[var(--line)]">
            <CardTitle className="text-base truncate">
              {selected ? selected.title || "Transcript" : "Select a conversation"}
            </CardTitle>
            {selected && (
              <Button variant="ghost" size="icon" onClick={() => handleDelete(selected.id)}>
                <Trash2 className="h-4 w-4 text-[var(--danger)]" />
              </Button>
            )}
          </CardHeader>
          <CardContent className="p-4 space-y-3 max-h-[500px] overflow-y-auto">
            {!selected ? (
              <p className="text-sm text-[var(--ink-secondary)] py-10 text-center">
                Click any conversation on the left to inspect the complete chat transcript.
              </p>
            ) : messages.length === 0 ? (
              <p className="text-sm text-[var(--ink-secondary)]">No messages recorded in this session.</p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      m.role === "user"
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[#111c36] border border-[var(--line-strong)] text-[var(--ink)]"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.content}</p>
                    {m.is_unanswered && m.role === "assistant" && (
                      <Badge variant="warning" className="mt-2">Marked unanswered</Badge>
                    )}
                    {m.sources && m.sources.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-[var(--line-strong)] flex flex-wrap gap-1.5">
                        {m.sources.map((s) => (
                          <a
                            key={s.url}
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] text-[var(--accent-ink)] hover:underline"
                          >
                            {s.title}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function ConversationsPage() {
  return (
    <Suspense fallback={null}>
      <ConversationsInner />
    </Suspense>
  );
}
