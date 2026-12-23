"use client";

import { Check, Circle } from "lucide-react";

export function PasswordStrength({ password }: { password: string }) {
  const checks = [
    { label: "At least 8 characters", met: password.length >= 8 },
    { label: "One uppercase letter (A-Z)", met: /[A-Z]/.test(password) },
    { label: "One lowercase letter (a-z)", met: /[a-z]/.test(password) },
    { label: "One number (0-9)", met: /[0-9]/.test(password) },
  ];

  const score = checks.filter((c) => c.met).length;
  const label =
    score === 0 ? "" : score <= 1 ? "Weak" : score === 2 ? "Fair" : score === 3 ? "Good" : "Strong";
  const barColor =
    score <= 1
      ? "bg-[var(--danger)]"
      : score === 2
      ? "bg-[var(--warning)]"
      : score === 3
      ? "bg-[var(--accent)]"
      : "bg-[var(--teal)]";

  if (!password) {
    return (
      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)]/70 p-3 space-y-1.5">
        <p className="text-[11px] font-medium text-[var(--ink-secondary)]">Password requirements</p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-[var(--ink-muted)]">
          {checks.map((c) => (
            <li key={c.label} className="flex items-center gap-1.5">
              <Circle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{c.label}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)]/70 p-3 space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[var(--ink-secondary)] font-medium">Password strength</span>
        <span className="font-semibold text-[var(--ink)]">{label}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((idx) => (
          <span
            key={idx}
            className={`h-1.5 rounded-full transition-colors duration-200 ${
              idx <= score ? barColor : "bg-[var(--line-strong)]"
            }`}
          />
        ))}
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
        {checks.map((c) => (
          <li
            key={c.label}
            className={`flex items-center gap-1.5 transition-colors ${
              c.met ? "text-[var(--teal-ink)] font-medium" : "text-[var(--ink-muted)]"
            }`}
          >
            {c.met ? (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span>{c.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
