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
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-blue-600 to-sky-400 shadow-lg shadow-blue-600/30">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-white"
        >
          <path
            d="M12 3L4.5 7.5V16.5L12 21L19.5 16.5V7.5L12 3Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="9.2" cy="11.5" r="2" fill="currentColor" />
          <circle cx="14.8" cy="11.5" r="2" fill="currentColor" />
          <path d="M11.2 11.5H12.8" stroke="currentColor" strokeWidth="1.8" />
          <path d="M9.5 15.5C10.8 16.5 13.2 16.5 14.5 15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </span>
      {showText && (
        <span className="text-lg font-bold tracking-tight text-white">
          TwinMind<span className="text-sky-400"> AI</span>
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
