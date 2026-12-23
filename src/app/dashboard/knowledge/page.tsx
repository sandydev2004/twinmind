"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  ExternalLink,
  FileUp,
  FolderPlus,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { formatRelativeDate } from "@/lib/utils";
import type {
  DigitalTwin,
  KnowledgeChunk,
  KnowledgeSource,
  SourceReference,
  Website,
} from "@/lib/types/database";

export default function KnowledgeBasePage() {
  const [websites, setWebsites] = useState<Website[]>([]);
  const [twins, setTwins] = useState<DigitalTwin[]>([]);
  const [sources, setSources] = useState<KnowledgeSource[]>([]);
  const [websiteId, setWebsiteId] = useState("");
  const [search, setSearch] = useState("");
  const [chunks, setChunks] = useState<KnowledgeChunk[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Upload & manual entry state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [folder, setFolder] = useState("General");
  const [sourceTwinId, setSourceTwinId] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [manualType, setManualType] = useState<"faq" | "catalogue" | "business_info" | "manual">("faq");
  const [manualContent, setManualContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // RAG test query
  const [question, setQuestion] = useState("");
  const [testing, setTesting] = useState(false);
  const [ragResult, setRagResult] = useState<{
    answer: string;
    isUnanswered: boolean;
    sources: SourceReference[];
    retrievedCount: number;
  } | null>(null);

  async function fetchChunks(targetSite = websiteId, q = search) {
    const params = new URLSearchParams();
    if (targetSite) params.set("websiteId", targetSite);
    if (q.trim()) params.set("q", q.trim());
    const res = await fetch(`/api/knowledge?${params.toString()}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load chunks.");
    setChunks(json.chunks || []);
  }

  async function fetchSources() {
    const res = await fetch("/api/knowledge/sources");
    if (res.ok) {
      const json = await res.json();
      setSources(json.sources || []);
    }
  }

  useEffect(() => {
    Promise.all([
      fetch("/api/websites").then((r) => (r.ok ? r.json() : { websites: [] })),
      fetch("/api/twins").then((r) => (r.ok ? r.json() : { twins: [] })),
      fetchSources(),
      fetchChunks("", ""),
    ])
      .then(([siteJson, twinJson]) => {
        const list = (siteJson.websites || []) as Website[];
        setWebsites(list);
        if (list.length > 0) setWebsiteId(list[0].id);
        setTwins(twinJson.twins || []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Load error."))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleFileUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile) return;
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      const form = new FormData();
      form.set("file", uploadFile);
      form.set("title", uploadFile.name);
      form.set("folder", folder.trim() || "Uploads");
      if (sourceTwinId) form.set("twin_id", sourceTwinId);

      const res = await fetch("/api/knowledge/sources", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Upload failed.");
        return;
      }
      setUploadFile(null);
      if (json.indexing?.status === "failed") {
        setError(json.indexing.errorMessage || "File saved, but embedding failed.");
      } else {
        setNotice(`File processed and indexed into ${json.indexing?.chunkCount || 0} chunk(s).`);
      }
      await Promise.all([fetchSources(), fetchChunks()]);
    } catch {
      setError("Network error while uploading file.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/knowledge/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: manualTitle.trim(),
          folder: folder.trim() || "General",
          source_type: manualType,
          twin_id: sourceTwinId || null,
          content: manualContent.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not save knowledge source.");
        return;
      }
      setManualTitle("");
      setManualContent("");
      if (json.indexing?.status === "failed") {
        setError(json.indexing.errorMessage || "Saved content, but embedding failed.");
      } else {
        setNotice(`Knowledge indexed (${json.indexing?.chunkCount || 0} chunk(s)).`);
      }
      await Promise.all([fetchSources(), fetchChunks()]);
    } catch {
      setError("Network error while saving knowledge.");
    } finally {
      setSubmitting(false);
    }
  }

  async function reprocessSource(id: string) {
    setError("");
    setNotice("");
    const res = await fetch(`/api/knowledge/sources/${id}`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Reprocessing failed.");
      return;
    }
    setNotice("Knowledge source reprocessed successfully.");
    await Promise.all([fetchSources(), fetchChunks()]);
  }

  async function deleteSource(id: string) {
    const res = await fetch(`/api/knowledge/sources/${id}`, { method: "DELETE" });
    if (res.ok) {
      setSources((prev) => prev.filter((s) => s.id !== id));
      fetchChunks().catch(() => {});
    }
  }

  async function handleTestQuery(e: React.FormEvent) {
    e.preventDefault();
    if (!websiteId || !question.trim()) return;
    setError("");
    setRagResult(null);
    setTesting(true);
    try {
      const res = await fetch("/api/knowledge/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ websiteId, question: question.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Semantic search test failed.");
        return;
      }
      setRagResult(json);
    } catch {
      setError("Network error while testing RAG query.");
    } finally {
      setTesting(false);
    }
  }

  async function handleDeleteChunk(id: string) {
    const res = await fetch(`/api/knowledge?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setChunks((prev) => prev.filter((c) => c.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
          Knowledge Base Management
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Upload documents (PDF, DOCX, TXT, CSV, JSON), organize FAQs and catalogues in folders, and inspect pgvector indexing status honestly.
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
          <Sparkles className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </Alert>
      )}

      {/* Upload + Manual Knowledge */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileUp className="h-4 w-4 text-[var(--accent)]" /> Upload Document
            </CardTitle>
            <CardDescription>
              Supports TXT, MD, CSV, JSON, DOCX, and searchable PDF (max 10 MB). Scanned or encrypted PDFs report an explicit error.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleFileUpload} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Folder</Label>
                  <Input value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="Policies" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Attach to Digital Twin</Label>
                  <select
                    value={sourceTwinId}
                    onChange={(e) => setSourceTwinId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)]"
                  >
                    <option value="">All Twins (Owner Scope)</option>
                    {twins.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <Input
                type="file"
                accept=".txt,.md,.csv,.json,.pdf,.docx"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              />
              <Button type="submit" disabled={submitting || !uploadFile}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
                Process &amp; Index File
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FolderPlus className="h-4 w-4 text-[var(--teal-ink)]" /> Add FAQ, Catalogue or Business Info
            </CardTitle>
            <CardDescription>Enter structured business knowledge directly without uploading a file.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleManualAdd} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Title (e.g. Return Policy FAQ)"
                  required
                />
                <select
                  value={manualType}
                  onChange={(e) => setManualType(e.target.value as typeof manualType)}
                  className="h-10 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)]"
                >
                  <option value="faq">FAQs</option>
                  <option value="catalogue">Product Catalogue</option>
                  <option value="business_info">Business Information</option>
                  <option value="manual">Manual Knowledge</option>
                </select>
              </div>
              <Textarea
                rows={3}
                value={manualContent}
                onChange={(e) => setManualContent(e.target.value)}
                placeholder="Paste FAQs, pricing rules, services, or product specs..."
                required
              />
              <Button type="submit" disabled={submitting || !manualTitle.trim() || !manualContent.trim()}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save & Index"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Connected Knowledge Sources */}
      {sources.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Document &amp; Manual Sources ({sources.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {sources.map((src) => (
              <div
                key={src.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--ink)] truncate">{src.title}</p>
                    <Badge variant="outline" className="text-[10px] uppercase">{src.source_type}</Badge>
                    <Badge variant="secondary" className="text-[10px]">{src.folder}</Badge>
                    <Badge
                      variant={
                        src.status === "indexed"
                          ? "success"
                          : src.status === "failed"
                          ? "destructive"
                          : "warning"
                      }
                    >
                      {src.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    {src.chunk_count} chunk(s) · Last sync {formatRelativeDate(src.last_synced_at)}
                  </p>
                  {src.error_message && (
                    <p className="text-xs text-[var(--warning)]">{src.error_message}</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => reprocessSource(src.id)}
                    title="Reprocess embeddings"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Reprocess
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => deleteSource(src.id)}>
                    <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Grounded RAG Tester */}
      <Card className="glass-card border-[var(--accent)]/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-[var(--accent)]" />
            Test Grounded Website Answer (English &amp; Hindi)
          </CardTitle>
          <CardDescription>
            Runs semantic similarity search against your stored embeddings and asks Gemini strictly using retrieved context.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleTestQuery} className="grid gap-3 md:grid-cols-12">
            <select
              value={websiteId}
              onChange={(e) => {
                setWebsiteId(e.target.value);
                fetchChunks(e.target.value, search).catch(() => {});
              }}
              className="md:col-span-3 h-10 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
            >
              {websites.length === 0 ? (
                <option value="">No websites yet</option>
              ) : (
                websites.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.display_name}
                  </option>
                ))
              )}
            </select>
            <Input
              className="md:col-span-7"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question your customers might ask..."
            />
            <Button
              type="submit"
              className="md:col-span-2"
              disabled={testing || !websiteId || !question.trim()}
            >
              {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : "Ask AI"}
            </Button>
          </form>

          {ragResult && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Badge variant={ragResult.isUnanswered ? "warning" : "success"}>
                  {ragResult.isUnanswered ? "Unanswered (Insufficient Context)" : "Grounded Answer"}
                </Badge>
                <span className="text-xs text-[var(--ink-muted)]">
                  {ragResult.retrievedCount} chunk(s) retrieved
                </span>
              </div>
              <p className="text-sm text-[var(--ink)] whitespace-pre-wrap leading-relaxed">
                {ragResult.answer}
              </p>
              {ragResult.sources.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--line)]">
                  {ragResult.sources.map((s) => (
                    <a
                      key={s.url}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] border border-[var(--accent)]/30 px-2 py-0.5 text-xs text-[var(--accent-ink)] hover:underline"
                    >
                      {s.title}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Search Chunks */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-muted)]" />
          <Input
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search indexed knowledge chunks..."
          />
        </div>
        <Button
          variant="secondary"
          onClick={() => fetchChunks(websiteId, search).catch(() => {})}
        >
          Search
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-[var(--ink-secondary)]">Loading knowledge chunks…</p>
      ) : chunks.length === 0 ? (
        <Card className="border-dashed border-[var(--line-strong)]">
          <CardContent className="py-12 text-center space-y-2">
            <BookOpen className="h-8 w-8 mx-auto text-[var(--ink-muted)]" />
            <p className="text-sm font-medium text-[var(--ink)]">No knowledge chunks found</p>
            <p className="text-xs text-[var(--ink-secondary)]">Upload a document, add FAQs, or scan a website to populate your AI knowledge base.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {chunks.map((chunk) => (
            <Card key={chunk.id} className="bg-[var(--surface)]">
              <CardContent className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--ink)]">
                      {chunk.source_title || chunk.source_url}
                    </p>
                    <p className="truncate text-xs text-[var(--accent)]">{chunk.source_url}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant={chunk.metadata?.embedded ? "success" : "warning"}>
                      {chunk.metadata?.embedded ? "Embedded" : "No Vector"}
                    </Badge>
                    <Badge variant="secondary">~{chunk.token_count} tok</Badge>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => handleDeleteChunk(chunk.id)}
                      aria-label="Delete chunk"
                    >
                      <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed whitespace-pre-wrap line-clamp-4">
                  {chunk.content}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
