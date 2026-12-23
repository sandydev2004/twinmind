"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  ArrowRight,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Alert } from "@/components/ui/alert";
import { formatRelativeDate } from "@/lib/utils";
import type { Website } from "@/lib/types/database";

const STATUS_LABELS: Record<string, string> = {
  pending: "Awaiting first scan",
  initializing: "Initializing",
  discovering: "Discovering pages",
  extracting: "Extracting content",
  processing: "Processing information",
  embedding: "Generating embeddings",
  indexing: "Building AI knowledge base",
  completed: "Completed",
  failed: "Failed",
};

export default function WebsitesPage() {
  const [websites, setWebsites] = useState<Website[]>([]);
  const [loading, setLoading] = useState(true);
  const [url, setUrl] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadWebsites() {
    const res = await fetch("/api/websites");
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load websites.");
    setWebsites(json.websites || []);
  }

  useEffect(() => {
    loadWebsites()
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
  }, []);

  async function handleAddWebsite(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/websites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url.trim(),
          display_name: displayName.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not add website.");
        return;
      }
      setUrl("");
      setDisplayName("");
      setNotice("Website added! Open its page to verify domain ownership before scanning.");
      await loadWebsites();
    } catch {
      setError("Network error while adding website.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleScan(id: string) {
    setError("");
    setNotice("");
    setScanningId(id);

    // Poll progress while scan runs
    const poll = setInterval(() => {
      loadWebsites().catch(() => {});
    }, 2000);

    try {
      const res = await fetch(`/api/websites/${id}/scan`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Website scan failed.");
      } else {
        setNotice(
          `Scan completed: ${json.result.pagesScanned} pages scanned, ${json.result.chunksCreated} chunks indexed.`
        );
      }
      await loadWebsites();
    } catch {
      setError("Network error while scanning website.");
    } finally {
      clearInterval(poll);
      setScanningId(null);
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!window.confirm(`Delete "${name}" and all of its scanned pages, chunks, and chatbots?`)) {
      return;
    }
    setError("");
    const res = await fetch(`/api/websites/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(json.error || "Failed to delete website.");
      return;
    }
    setWebsites((prev) => prev.filter((w) => w.id !== id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">My Websites</h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Connect authorized domains, verify ownership, and run SSRF-safe scans to build your AI knowledge base.
        </p>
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

      {/* Add Website Form */}
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="text-base">Connect a new website</CardTitle>
          <CardDescription>
            Localhost, private IPs, and cloud metadata endpoints are blocked. Robots.txt is always respected.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddWebsite} className="grid gap-3 md:grid-cols-12 items-end">
            <div className="md:col-span-6 space-y-1.5">
              <Label htmlFor="website-url">Website URL</Label>
              <Input
                id="website-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://yourbusiness.com"
                required
              />
            </div>
            <div className="md:col-span-4 space-y-1.5">
              <Label htmlFor="display-name">Display name (optional)</Label>
              <Input
                id="display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Main Marketing Site"
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Add
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Website List */}
      {loading ? (
        <div className="text-sm text-[var(--ink-secondary)]">Loading websites…</div>
      ) : websites.length === 0 ? (
        <Card className="border-dashed border-[var(--line-strong)]">
          <CardContent className="py-12 text-center space-y-2">
            <Globe className="h-8 w-8 mx-auto text-[var(--ink-muted)]" />
            <p className="text-sm font-medium text-[var(--ink)]">No websites connected yet</p>
            <p className="text-xs text-[var(--ink-secondary)]">Add your first website URL above to get started.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {websites.map((site) => {
            const isScanning =
              scanningId === site.id ||
              ["initializing", "discovering", "extracting", "processing", "embedding", "indexing"].includes(
                site.scan_status
              );
            return (
              <Card key={site.id} className="glass-card">
                <CardContent className="p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-[var(--ink)] truncate">
                          {site.display_name}
                        </h3>
                        {site.verified_at ? (
                          <Badge variant="success">
                            <CheckCircle2 className="h-3 w-3" /> Verified
                          </Badge>
                        ) : (
                          <Badge variant="warning">
                            <ShieldAlert className="h-3 w-3" /> Verification Required
                          </Badge>
                        )}
                        <Badge
                          variant={
                            site.scan_status === "completed"
                              ? "default"
                              : site.scan_status === "failed"
                              ? "destructive"
                              : "secondary"
                          }
                        >
                          {STATUS_LABELS[site.scan_status] || site.scan_status}
                        </Badge>
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)] mt-1 truncate">{site.url}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {site.verified_at && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isScanning}
                          onClick={() => handleScan(site.id)}
                        >
                          {isScanning ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          {site.last_scan_at ? "Rescan" : "Start Scan"}
                        </Button>
                      )}
                      <Button size="sm" asChild>
                        <Link href={`/dashboard/websites/${site.id}`}>
                          {site.verified_at ? "Details" : "Verify Domain"}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDelete(site.id, site.display_name)}
                        aria-label={`Delete ${site.display_name}`}
                      >
                        <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                      </Button>
                    </div>
                  </div>

                  {/* Progress & Stats */}
                  <div className="space-y-2">
                    <Progress value={site.scan_progress} />
                    <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-[var(--ink-secondary)]">
                      <span>Discovered: <strong className="text-[var(--ink)]">{site.pages_discovered}</strong></span>
                      <span>Scanned: <strong className="text-[var(--success)]">{site.pages_scanned}</strong></span>
                      <span>Failed: <strong className={site.pages_failed > 0 ? "text-[var(--danger)]" : "text-[var(--ink)]"}>{site.pages_failed}</strong></span>
                      <span>Schedule: <strong className="text-[var(--ink)] capitalize">{site.rescan_schedule}</strong></span>
                      <span>Last scan: <strong className="text-[var(--ink)]">{formatRelativeDate(site.last_scan_at)}</strong></span>
                    </div>
                  </div>

                  {site.scan_error && (
                    <Alert variant="warning" className="text-xs py-2">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{site.scan_error}</span>
                    </Alert>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
