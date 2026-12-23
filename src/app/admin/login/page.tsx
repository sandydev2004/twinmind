"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2, LockKeyhole, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth/client";
import { loginSchema } from "@/lib/validation/schemas";

function AdminLoginForm() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next") || "/admin";
  const safeNext =
    rawNext.startsWith("/admin") && !rawNext.startsWith("/admin/login") ? rawNext : "/admin";
  const setupRequiredParam = searchParams.get("setup") === "required";

  const [setupRequired, setSetupRequired] = useState(setupRequiredParam);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Enter valid administrator credentials.");
      return;
    }

    setLoading(true);
    try {
      const { error: signInErr } = await authClient.signIn.email({
        email: parsed.data.email,
        password: parsed.data.password,
        rememberMe: false,
        callbackURL: safeNext,
      });

      if (signInErr) {
        setError(signInErr.message || "Invalid email or password.");
        return;
      }

      // Strictly verify role server-side against Neon PostgreSQL before entering /admin
      const checkRes = await fetch("/api/admin/session", { cache: "no-store" });
      if (!checkRes.ok) {
        const checkJson = await checkRes.json().catch(() => ({}));
        await authClient.signOut().catch(() => {});
        setError(
          checkJson.error ||
            "Access denied. This account does not have Administrator or Super Admin privileges."
        );
        return;
      }

      const checkJson = await checkRes.json();
      const roleLabel =
        checkJson?.user?.role === "super_admin" ? "Super Admin" : "Administrator";

      toast({
        title: `${roleLabel} verified`,
        description: "Entering TwinMind AI control plane.",
        tone: "success",
      });
      router.push(safeNext);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify administrator access.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--canvas)] grid lg:grid-cols-12">
      {/* Left Security Column */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between border-r border-[var(--line)] bg-[var(--surface-subtle)] p-10 xl:p-14">
        <div className="flex items-center justify-between">
          <BrandLogo href="/" />
          <ThemeToggle />
        </div>

        <div className="space-y-6 max-w-md animate-fade-up">
          <Badge variant="warning" className="gap-1.5 w-fit">
            <ShieldCheck className="h-3.5 w-3.5" /> Restricted Control Plane
          </Badge>
          <h2 className="text-3xl font-bold text-[var(--ink)] leading-tight tracking-tight">
            TwinMind AI Super Admin Console
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            This portal is isolated from the customer workspace. Access requires an explicit{" "}
            <code className="text-[var(--ink)]">super_admin</code> or{" "}
            <code className="text-[var(--ink)]">admin</code> role verified server-side in Neon
            PostgreSQL on every request.
          </p>

          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 space-y-2.5 text-xs text-[var(--ink-secondary)]">
            <div className="flex items-start gap-2.5">
              <LockKeyhole className="h-4 w-4 shrink-0 text-[var(--warning)] mt-0.5" />
              <p>No default or hardcoded administrator credentials exist anywhere in the codebase.</p>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--teal-ink)] mt-0.5" />
              <p>
                Normal user sessions are blocked from entering <code>/admin</code> and redirected to{" "}
                <code>/dashboard</code>.
              </p>
            </div>
          </div>
        </div>

        <div className="text-xs text-[var(--ink-muted)]">
          All sign-ins and privileged mutations are audited in Neon PostgreSQL.
        </div>
      </aside>

      {/* Right Admin Form Column */}
      <main className="lg:col-span-7 flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-14">
        <div className="lg:hidden flex items-center justify-between mb-8 max-w-md w-full mx-auto">
          <BrandLogo href="/" />
          <ThemeToggle />
        </div>

        <div className="mx-auto w-full max-w-md space-y-4 animate-fade-up">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8 shadow-[var(--shadow-card)]">
            <div className="mb-6 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--warning-soft)] border border-[var(--warning)]/25 text-[var(--warning)]">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <Badge variant="warning">Admin Login</Badge>
              </div>
              <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight pt-1">
                Administrator Sign In
              </h1>
              <p className="text-sm text-[var(--ink-secondary)]">
                Authenticate with your Neon Managed Better Auth account. Role authorization is
                checked server-side.
              </p>
            </div>

            {setupRequired && (
              <Alert variant="warning" className="mb-4 text-xs">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Neon PostgreSQL / Better Auth environment variables must be configured in{" "}
                  <code>.env.local</code> before signing in.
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
                <Label htmlFor="admin-email">Authorized email</Label>
                <Input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@yourdomain.com"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-password">Password</Label>
                <PasswordInput
                  id="admin-password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying privileges…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Sign In to Admin Console
                  </>
                )}
              </Button>
            </form>

            <div className="mt-6 pt-5 border-t border-[var(--line)] flex items-center justify-between text-xs text-[var(--ink-secondary)]">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Standard User Login
              </Link>
              <Link href="/forgot-password" className="text-[var(--accent)] hover:underline">
                Reset password
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <AdminLoginForm />
    </Suspense>
  );
}
