"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2, Sparkles } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";

function OnboardingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState(searchParams.get("url") || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const presetUrl = searchParams.get("url") || "";
    fetch("/api/onboarding")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.profile) {
          if (data.profile.full_name) setFullName(data.profile.full_name);
          if (data.profile.business_name) setBusinessName(data.profile.business_name);
          if (data.profile.business_type) setBusinessType(data.profile.business_type);
          if (!presetUrl && data.profile.website_url) setWebsiteUrl(data.profile.website_url);
        }
      })
      .catch(() => {});
    // Only prefill once on mount; never overwrite user input
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveAndContinue(skipOptional = false) {
    setError("");
    setLoading(true);
    try {
      const payload = skipOptional
        ? { full_name: fullName.trim() || undefined }
        : {
            full_name: fullName.trim() || undefined,
            business_name: businessName.trim(),
            business_type: businessType.trim(),
            website_url: websiteUrl.trim(),
          };

      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save onboarding details.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while saving your profile.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Welcome to TwinMind AI"
      subtitle="Tell us a bit about your business so we can personalize your workspace."
    >
      <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--teal-soft)] border border-[var(--teal)]/25 px-3 py-1 text-xs font-medium text-[var(--teal-ink)]">
        <Sparkles className="h-3.5 w-3.5" />
        Quick setup — under 30 seconds
      </div>

      {error && (
        <Alert variant="destructive" className="mb-4 text-xs">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </Alert>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveAndContinue(false);
        }}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <Label htmlFor="fullName">Your name</Label>
          <Input
            id="fullName"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Alex Sharma"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="businessName">Business name (optional)</Label>
          <Input
            id="businessName"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Acme Digital"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="businessType">Industry (optional)</Label>
          <Input
            id="businessType"
            value={businessType}
            onChange={(e) => setBusinessType(e.target.value)}
            placeholder="SaaS, E-commerce, Agency, Healthcare..."
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="websiteUrl">Website URL (optional)</Label>
          <Input
            id="websiteUrl"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            placeholder="https://yourbusiness.com"
          />
        </div>

        <div className="flex flex-col gap-2 pt-2">
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                Continue to Dashboard
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={loading}
            onClick={() => saveAndContinue(true)}
          >
            Skip for now
          </Button>
        </div>
      </form>
    </AuthShell>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={null}>
      <OnboardingForm />
    </Suspense>
  );
}
