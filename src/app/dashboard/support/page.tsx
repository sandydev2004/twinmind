"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, HelpCircle, Loader2, ShieldAlert } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";

export default function SupportPage() {
  const [targetUrl, setTargetUrl] = useState("");
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/support/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_url: targetUrl.trim(),
          reason: reason.trim(),
          details: details.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not submit report.");
        return;
      }
      setTargetUrl("");
      setReason("");
      setDetails("");
      setNotice("Report submitted. Our admin team will review it in the moderation queue.");
    } catch {
      setError("Network error while submitting report.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
          Help &amp; Support
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Quick setup checklist, troubleshooting tips, and abuse reporting.
        </p>
      </div>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HelpCircle className="h-4 w-4 text-[var(--accent)]" />
            Quick Setup Checklist
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5 text-sm text-[var(--ink-secondary)]">
          <p>1. Connect your domain in <strong>My Websites</strong> and verify ownership via DNS TXT, HTML meta tag, or well-known file.</p>
          <p>2. Run a website scan to extract clean content, chunk it, and store pgvector embeddings.</p>
          <p>3. Create a chatbot in <strong>Chatbot Builder</strong>, customize welcome message/language/lead capture, and copy the embed script.</p>
          <p>4. Paste the script on your website and review real visitor conversations &amp; insights inside your dashboard.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            Report Abuse or Support Issue
          </CardTitle>
          <CardDescription>
            Submissions are stored in PostgreSQL and reviewed directly inside the Admin Panel.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </Alert>
          )}
          {notice && (
            <Alert variant="success">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </Alert>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Website URL (optional)</Label>
              <Input
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://example.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Subject / Reason</Label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Unauthorized domain scan or support question"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Details</Label>
              <Textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share any relevant details…"
              />
            </div>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit Report
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
