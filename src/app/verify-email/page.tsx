"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MailCheck, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { authClient } from "@/lib/auth/client";

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleResend() {
    setError("");
    setMessage("");
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setLoading(true);
    try {
      const { error: resendErr } = await authClient.sendVerificationEmail({
        email: email.trim(),
        callbackURL: `${window.location.origin}/auth/callback?next=/onboarding`,
      });
      if (resendErr) setError(resendErr.message || "Could not resend email.");
      else setMessage("Verification email resent! Please check your inbox.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Verify your email"
      subtitle="Confirm your email address to activate your TwinMind AI workspace."
    >
      <div className="space-y-4">
        <div className="flex justify-center py-2">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 text-[var(--accent)]">
            <MailCheck className="h-7 w-7" />
          </span>
        </div>
        <p className="text-sm text-[var(--ink-secondary)] text-center leading-relaxed">
          We sent a verification link to{" "}
          <strong className="text-[var(--ink)]">{email || "your email address"}</strong>. Click the
          link to continue to onboarding.
        </p>

        {message && (
          <Alert variant="success" className="text-xs">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{message}</span>
          </Alert>
        )}
        {error && (
          <Alert variant="destructive" className="text-xs">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </Alert>
        )}

        <div className="space-y-2 pt-2">
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
          />
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={handleResend}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Resending…
              </>
            ) : (
              "Resend Verification Email"
            )}
          </Button>
        </div>

        <p className="text-center text-sm text-[var(--ink-secondary)] pt-2">
          Already verified?{" "}
          <Link href="/login" className="text-[var(--accent)] hover:underline font-medium">
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailInner />
    </Suspense>
  );
}
