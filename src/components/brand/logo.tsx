import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandLogo({
  href = "/",
  className,
  showText = true,
}: {
  href?: string | null;
  className?: string;
  showText?: boolean;
}) {
  const inner = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-white shadow-sm">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect x="4" y="4" width="7" height="7" rx="2" fill="currentColor" />
          <rect x="13" y="4" width="7" height="7" rx="2" fill="currentColor" fillOpacity="0.65" />
          <rect x="4" y="13" width="7" height="7" rx="2" fill="currentColor" fillOpacity="0.65" />
          <rect x="13" y="13" width="7" height="7" rx="2" fill="#2dd4bf" />
        </svg>
      </span>
      {showText && (
        <span className="text-[17px] font-bold tracking-tight text-[var(--ink)] font-[var(--font-jakarta)]">
          TwinMind<span className="text-[var(--teal-ink)] font-semibold"> AI</span>
        </span>
      )}
    </span>
  );

  if (!href) return inner;
  return (
    <Link href={href} className="inline-flex items-center focus:outline-none">
      {inner}
    </Link>
  );
}
