"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Download, Search, Trash2, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { formatRelativeDate } from "@/lib/utils";
import type { Lead, LeadStatus } from "@/lib/types/database";

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadLeads() {
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (statusFilter) params.set("status", statusFilter);
    const res = await fetch(`/api/leads?${params.toString()}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load leads.");
    setLeads(json.leads || []);
  }

  useEffect(() => {
    loadLeads()
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function updateStatus(id: string, status: LeadStatus) {
    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
    }
  }

  async function deleteLead(id: string) {
    if (!window.confirm("Delete this lead permanently?")) return;
    const res = await fetch(`/api/leads/${id}`, { method: "DELETE" });
    if (res.ok) {
      setLeads((prev) => prev.filter((l) => l.id !== id));
    }
  }

  function exportCsv() {
    const params = new URLSearchParams({ format: "csv" });
    if (search.trim()) params.set("q", search.trim());
    if (statusFilter) params.set("status", statusFilter);
    window.location.href = `/api/leads?${params.toString()}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">Leads</h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Consent-verified visitor enquiries captured directly through your AI chatbots.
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

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-muted)]" />
          <Input
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or enquiry..."
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
        >
          <option value="">All statuses</option>
          <option value="new">New</option>
          <option value="qualified">Qualified</option>
          <option value="contacted">Contacted</option>
          <option value="archived">Archived</option>
        </select>
        <Button variant="secondary" onClick={() => loadLeads().catch(() => {})}>
          Filter
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-[var(--ink-secondary)]">Loading leads…</p>
      ) : leads.length === 0 ? (
        <Card className="border-dashed border-[var(--line-strong)]">
          <CardContent className="py-12 text-center space-y-2">
            <Users className="h-8 w-8 mx-auto text-[var(--ink-muted)]" />
            <p className="text-sm font-medium text-[var(--ink)]">No leads captured yet</p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Enable lead capture in your Chatbot Builder to collect consented visitor enquiries.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {leads.map((lead) => (
            <Card key={lead.id} className="glass-card">
              <CardContent className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-semibold text-[var(--ink)]">{lead.name}</p>
                    <Badge
                      variant={
                        lead.status === "contacted"
                          ? "success"
                          : lead.status === "archived"
                          ? "secondary"
                          : "default"
                      }
                    >
                      {lead.status}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      Score: {lead.score ?? 0} · {(lead.intent_level || "low").toUpperCase()} intent
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      Consent verified
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--accent-ink)]">
                    {lead.email}
                    {lead.phone ? ` · ${lead.phone}` : ""}
                  </p>
                  <p className="text-sm text-[var(--ink)] leading-relaxed pt-1">{lead.enquiry}</p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Captured {formatRelativeDate(lead.created_at)}
                    {lead.conversation_id ? ` · Conversation ${lead.conversation_id.slice(0, 8)}…` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {lead.status !== "contacted" && (
                    <Button size="sm" variant="secondary" onClick={() => updateStatus(lead.id, "contacted")}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Contacted
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => deleteLead(lead.id)}
                    aria-label="Delete lead"
                  >
                    <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
