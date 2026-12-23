import Link from "next/link";
import { BrandLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <BrandLogo />
          <Button variant="outline" size="sm" asChild>
            <Link href="/">Back Home</Link>
          </Button>
        </div>
        <h1 className="text-3xl font-bold text-[var(--ink)]">Terms &amp; Conditions</h1>
        <p className="text-sm text-[var(--ink-secondary)]">Last updated: {new Date().toISOString().slice(0, 10)}</p>
        <div className="space-y-4 text-sm leading-relaxed text-[var(--ink-secondary)]">
          <p>
            By creating an account on TwinMind AI, you agree to connect and scan only websites that
            you own or are explicitly authorized to index. Attempting to scan private networks,
            bypass robots.txt restrictions, or scrape restricted systems is prohibited.
          </p>
          <p>
            AI-generated answers are grounded in your connected website knowledge base, but you are
            responsible for reviewing published chatbot responses and keeping your website content
            accurate and current.
          </p>
          <p>
            Subscription quotas (websites, chatbots, and monthly AI messages) are enforced on the
            backend according to your active plan. Accounts violating acceptable use policies may
            be suspended by platform administrators.
          </p>
        </div>
      </div>
    </div>
  );
}
