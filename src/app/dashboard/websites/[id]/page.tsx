"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Alert } from "@/components/ui/alert";
import { formatRelativeDate } from "@/lib/utils";
import type { RescanSchedule, VerificationMethod, Website, WebsitePage } from "@/lib/types/database";

export default function WebsiteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [website, setWebsite] = useState<Website | null>(null);
  const [pages, setPages] = useState<WebsitePage[]>([]);
  const [chunkCount, setChunkCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState<VerificationMethod>("dns_txt");
  const [verifying, setVerifying] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [schedule, setSchedule] = useState<RescanSchedule>("manual");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadDetail() {
    const res = await fetch(`/api/websites/${id}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Website not found.");
    setWebsite(json.website);
    setPages(json.pages || []);
    setChunkCount(json.chunkCount || 0);
    setSchedule(json.website.rescan_schedule);
  }

  useEffect(() => {
    loadDetail()
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load website."))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleVerify() {
    setError("");
    setNotice("");
    setVerifying(true);
    try {
      const res = await fetch(`/api/websites/${id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Ownership verification failed.");
        return;
      }
      setNotice(json.message || "Domain ownership verified!");
      await loadDetail();
    } catch {
      setError("Network error while verifying ownership.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleScan() {
    setError("");
    setNotice("");
    setScanning(true);
    const poll = setInterval(() => loadDetail().catch(() => {}), 2000);
    try {
      const res = await fetch(`/api/websites/${id}/scan`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Scan failed.");
      } else {
        setNotice(
          `Scan completed: ${json.result.pagesScanned} pages indexed into ${json.result.chunksCreated} chunks.`
        );
      }
      await loadDetail();
    } catch {
      setError("Network error while running scan.");
    } finally {
      clearInterval(poll);
      setScanning(false);
    }
  }

  async function handleScheduleChange(next: RescanSchedule) {
    setError("");
    setNotice("");
    const res = await fetch(`/api/websites/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rescan_schedule: next }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not update rescan schedule.");
      return;
    }
    setSchedule(next);
    setWebsite(json.website);
    setNotice(`Rescan schedule updated to ${next}.`);
  }

  function copyText(text: string) {
    navigator.clipboard.writeText(text).then(() => setNotice("Copied to clipboard."));
  }

  if (loading) return <div className="text-sm text-slate-400">Loading website details…</div>;
  if (!website) {
    return (
      <div className="space-y-4">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error || "Website not found."}</span>
        </Alert>
        <Button variant="outline" asChild>
          <Link href="/dashboard/websites">Back to My Websites</Link>
        </Button>
      </div>
    );
  }

  const metaTag = `<meta name="twinmind-verification" content="${website.verification_token}" />`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/dashboard/websites"
            className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to My Websites
          </Link>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            {website.display_name}
            {website.verified_at ? (
              <Badge variant="success">Verified</Badge>
            ) : (
              <Badge variant="warning">Unverified</Badge>
            )}
          </h1>
          <p className="text-xs text-slate-400">{website.url}</p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={schedule}
            onChange={(e) => handleScheduleChange(e.target.value as RescanSchedule)}
            className="h-9 rounded-xl border border-slate-700 bg-[#070e1f] px-3 text-xs text-slate-100"
            aria-label="Rescan schedule"
          >
            <option value="manual">Manual rescan</option>
            <option value="daily">Daily rescan (Pro+)</option>
            <option value="weekly">Weekly rescan (Pro+)</option>
            <option value="monthly">Monthly rescan (Pro+)</option>
          </select>
          <Button
            onClick={handleScan}
            disabled={!website.verified_at || scanning}
          >
            {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            {website.last_scan_at ? "Rescan Website" : "Start Full Scan"}
          </Button>
        </div>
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

      {/* Ownership Verification Card */}
      {!website.verified_at && (
        <Card className="glass-card border-amber-500/35">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-5 w-5 text-amber-400" />
              Verify Website Ownership
            </CardTitle>
            <CardDescription>
              Before full crawling is enabled, prove that you own or manage{" "}
              <strong className="text-slate-200">{website.hostname}</strong>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["dns_txt", "DNS TXT Record"],
                  ["meta_tag", "HTML Meta Tag"],
                  ["well_known", "Well-Known File"],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  size="sm"
                  variant={method === key ? "default" : "outline"}
                  onClick={() => setMethod(key)}
                >
                  {label}
                </Button>
              ))}
            </div>

            {method === "dns_txt" && (
              <div className="rounded-xl bg-[#060c1b] border border-slate-800 p-4 space-y-2 text-xs">
                <p className="text-slate-300">Add a TXT record to your DNS configuration:</p>
                <p className="text-slate-400">Host: <code className="text-sky-300">_twinmind.{website.hostname}</code> (or root domain)</p>
                <div className="flex items-center justify-between gap-2 bg-slate-900 rounded-lg p-2.5">
                  <code className="text-sky-300 break-all">{website.verification_token}</code>
                  <Button size="icon" variant="ghost" onClick={() => copyText(website.verification_token)}>
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}

            {method === "meta_tag" && (
              <div className="rounded-xl bg-[#060c1b] border border-slate-800 p-4 space-y-2 text-xs">
                <p className="text-slate-300">Paste this tag inside the <code>&lt;head&gt;</code> of your homepage:</p>
                <div className="flex items-center justify-between gap-2 bg-slate-900 rounded-lg p-2.5">
                  <code className="text-sky-300 break-all">{metaTag}</code>
                  <Button size="icon" variant="ghost" onClick={() => copyText(metaTag)}>
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}

            {method === "well_known" && (
              <div className="rounded-xl bg-[#060c1b] border border-slate-800 p-4 space-y-2 text-xs">
                <p className="text-slate-300">
                  Host a plain text file at{" "}
                  <code className="text-sky-300">{website.normalized_origin}/.well-known/twinmind-verification.txt</code>{" "}
                  containing:
                </p>
                <div className="flex items-center justify-between gap-2 bg-slate-900 rounded-lg p-2.5">
                  <code className="text-sky-300 break-all">{website.verification_token}</code>
                  <Button size="icon" variant="ghost" onClick={() => copyText(website.verification_token)}>
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}

            <Button onClick={handleVerify} disabled={verifying}>
              {verifying && <Loader2 className="h-4 w-4 animate-spin" />}
              Verify Ownership Now
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Scan Status Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Scan Summary</CardTitle>
          <CardDescription>
            Status: <span className="capitalize text-sky-300">{website.scan_status}</span> · Last scan:{" "}
            {formatRelativeDate(website.last_scan_at)}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Progress value={website.scan_progress} />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-xl bg-slate-900/70 p-3">
              <p className="text-xs text-slate-400">Discovered</p>
              <p className="text-xl font-bold text-white mt-1">{website.pages_discovered}</p>
            </div>
            <div className="rounded-xl bg-slate-900/70 p-3">
              <p className="text-xs text-slate-400">Scanned</p>
              <p className="text-xl font-bold text-emerald-400 mt-1">{website.pages_scanned}</p>
            </div>
            <div className="rounded-xl bg-slate-900/70 p-3">
              <p className="text-xs text-slate-400">Failed</p>
              <p className="text-xl font-bold text-red-400 mt-1">{website.pages_failed}</p>
            </div>
            <div className="rounded-xl bg-slate-900/70 p-3">
              <p className="text-xs text-slate-400">Knowledge Chunks</p>
              <p className="text-xl font-bold text-sky-400 mt-1">{chunkCount}</p>
            </div>
          </div>
          {website.scan_error && (
            <Alert variant="warning" className="text-xs">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{website.scan_error}</span>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Crawled Pages Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Crawled Pages ({pages.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {pages.length === 0 ? (
            <p className="text-sm text-slate-400">No pages crawled yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2.5 pr-4">Page</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">HTTP</th>
                    <th className="py-2.5 px-3">Chunks</th>
                    <th className="py-2.5 pl-3">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {pages.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4 max-w-xs">
                        <p className="truncate font-medium text-white">{p.title || p.url}</p>
                        <p className="truncate text-slate-500">{p.url}</p>
                      </td>
                      <td className="py-3 px-3">
                        <Badge
                          variant={
                            p.status === "scanned"
                              ? "success"
                              : p.status === "failed"
                              ? "destructive"
                              : "secondary"
                          }
                        >
                          {p.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-slate-300">{p.http_status || "—"}</td>
                      <td className="py-3 px-3 text-slate-300">{p.chunk_count}</td>
                      <td className="py-3 pl-3 text-slate-400">{p.error_message || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
