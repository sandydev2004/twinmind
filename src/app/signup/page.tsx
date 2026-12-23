"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordStrength } from "@/components/ui/password-strength";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth/client";
import { signupSchema } from "@/lib/validation/schemas";
import { isGoogleOAuthEnabled } from "@/lib/env";

function SignupForm() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const presetUrl = searchParams.get("url") || "";
  const googleEnabled = isGoogleOAuthEnabled();

  const [setupRequired, setSetupRequired] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((j) => {
        if (j?.integrations && (!j.integrations.neonDatabase || !j.integrations.neonAuth)) {
          setSetupRequired(true);
        }
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const parsed = signupSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      acceptedTerms,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Please check your details.");
      return;
    }

    setLoading(true);
    try {
      const nextPath = presetUrl
        ? `/onboarding?url=${encodeURIComponent(presetUrl)}`
        : "/onboarding";

      const { data, error: signUpErr } = await authClient.signUp.email({
        name: parsed.data.fullName,
        email: parsed.data.email,
        password: parsed.data.password,
        callbackURL: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
      });

      if (signUpErr) {
        setError(signUpErr.message || "Could not create account.");
        return;
      }

      toast({
        title: "Account created",
        description: data?.token ? "Let's set up your workspace." : "Please verify your email to continue.",
        tone: "success",
      });

      if (data?.token) {
        router.push(nextPath);
        router.refresh();
      } else {
        router.push(`/verify-email?email=${encodeURIComponent(parsed.data.email)}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignup() {
    setError("");
    try {
      const { error: oauthErr } = await authClient.signIn.social({
        provider: "google",
        callbackURL: `${window.location.origin}/auth/callback?next=/onboarding`,
      });
      if (oauthErr) setError(oauthErr.message || "Google sign-in failed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.");
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Launch your business AI workforce in under two minutes."
    >
      {setupRequired && (
        <Alert variant="warning" className="mb-4 text-xs">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Neon Auth environment variables are not configured yet. Copy{" "}
            <code>.env.example</code> to <code>.env.local</code> to enable live sign-up.
          </span>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive" className="mb-4 text-xs">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="fullName">Full name</Label>
          <Input
            id="fullName"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Alex Sharma"
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Work email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Create a strong password"
            required
          />
        </div>

        <PasswordStrength password={password} />

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm password</Label>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your password"
            required
          />
          {confirmPassword && password !== confirmPassword && (
            <p className="text-xs text-[var(--danger)]">Passwords do not match.</p>
          )}
        </div>

        <label className="flex items-start gap-2.5 text-xs text-[var(--ink-secondary)] leading-relaxed cursor-pointer">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-[var(--accent)] cursor-pointer"
          />
          <span>
            I accept the{" "}
            <Link href="/terms" className="text-[var(--accent)] hover:underline font-medium">
              Terms &amp; Conditions
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-[var(--accent)] hover:underline font-medium">
              Privacy Policy
            </Link>
            .
          </span>
        </label>

        <Button type="submit" size="lg" className="w-full" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Creating account…
            </>
          ) : (
            "Create Account"
          )}
        </Button>
      </form>

      {googleEnabled && (
        <>
          <div className="my-5 flex items-center gap-3 text-[11px] font-medium text-[var(--ink-muted)]">
            <span className="h-px flex-1 bg-[var(--line)]" />
            OR
            <span className="h-px flex-1 bg-[var(--line)]" />
          </div>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full"
            onClick={handleGoogleSignup}
          >
            Continue with Google
          </Button>
        </>
      )}

      <p className="mt-6 text-center text-sm text-[var(--ink-secondary)]">
        Already have an account?{" "}
        <Link href="/login" className="text-[var(--accent)] hover:underline font-medium">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}
