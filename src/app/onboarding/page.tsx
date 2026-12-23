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
    // Only prefill once on mount; never overwrite fields as the user types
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
      subtitle="Tell us a bit about your business so we can personalize your workspace. Optional fields can be skipped."
    >
      <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 px-3 py-1 text-xs text-sky-300">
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
          <Label htmlFor="fullName">What is your name?</Label>
          <Input
            id="fullName"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="businessName">
            What is your business name? <span className="text-slate-500">(optional)</span>
          </Label>
          <Input
            id="businessName"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Acme Retail Pvt. Ltd."
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="businessType">
            What type of business do you operate? <span className="text-slate-500">(optional)</span>
          </Label>
          <Input
            id="businessType"
            value={businessType}
            onChange={(e) => setBusinessType(e.target.value)}
            placeholder="E-commerce, SaaS, Healthcare, Agency, Education..."
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="websiteUrl">
            What is your website URL? <span className="text-slate-500">(optional)</span>
          </Label>
          <Input
            id="websiteUrl"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            placeholder="https://yourbusiness.com"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <Button
            type="button"
            variant="ghost"
            className="sm:w-auto"
            onClick={() => saveAndContinue(true)}
            disabled={loading}
          >
            Skip for now
          </Button>
          <Button type="submit" className="flex-1" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              <>
                Go to Dashboard
                <ArrowRight className="h-4 w-4" />
              </>
            )}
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
