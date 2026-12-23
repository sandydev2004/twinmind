"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth/client";
import { loginSchema } from "@/lib/validation/schemas";
import { isGoogleOAuthEnabled } from "@/lib/env";

function LoginForm() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next") || "/dashboard";
  const safeNext =
    nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard";
  const setupRequiredParam = searchParams.get("setup") === "required";
  const callbackError = searchParams.get("error") === "auth_callback_failed";

  const googleEnabled = isGoogleOAuthEnabled();
  const [setupRequired, setSetupRequired] = useState(setupRequiredParam);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState(
    callbackError ? "Email verification or sign-in link expired. Please sign in again." : ""
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Restore remembered email hint only (never stores passwords)
    const remembered = window.localStorage.getItem("tm_remembered_email");
    if (remembered) setEmail(remembered);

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

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Enter valid credentials.");
      return;
    }

    setLoading(true);
    try {
      const { error: signInErr } = await authClient.signIn.email({
        email: parsed.data.email,
        password: parsed.data.password,
        rememberMe,
        callbackURL: safeNext,
      });

      if (signInErr) {
        setError(signInErr.message || "Invalid email or password.");
        return;
      }

      if (rememberMe) {
        window.localStorage.setItem("tm_remembered_email", parsed.data.email);
      } else {
        window.localStorage.removeItem("tm_remembered_email");
      }

      toast({ title: "Signed in", description: "Welcome back to TwinMind AI.", tone: "success" });
      router.push(safeNext);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError("");
    try {
      const { error: oauthErr } = await authClient.signIn.social({
        provider: "google",
        callbackURL: `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
      });
      if (oauthErr) setError(oauthErr.message || "Google login failed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google login failed.");
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to access your AI Digital Twins, agents, and automation workspace."
    >
      {setupRequired && (
        <Alert variant="warning" className="mb-4 text-xs">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Configure <code>DATABASE_URL</code>, <code>NEON_AUTH_BASE_URL</code>, and{" "}
            <code>NEON_AUTH_COOKIE_SECRET</code> in <code>.env.local</code> to enable Neon PostgreSQL
            and Managed Better Auth.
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
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            required
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded border-[var(--line-strong)] accent-[var(--accent)] cursor-pointer"
          />
          <span>Remember me on this device</span>
        </label>

        <Button type="submit" size="lg" className="w-full" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Signing in…
            </>
          ) : (
            "Sign In"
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
          <Button type="button" variant="outline" size="lg" className="w-full" onClick={handleGoogleLogin}>
            Continue with Google
          </Button>
        </>
      )}

      <p className="mt-6 text-center text-sm text-[var(--ink-secondary)]">
        New to TwinMind AI?{" "}
        <Link href="/signup" className="text-[var(--accent)] hover:underline font-medium">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
