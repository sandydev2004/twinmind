import Link from "next/link";
import { BrandLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <BrandLogo />
          <Button variant="outline" size="sm" asChild>
            <Link href="/">Back Home</Link>
          </Button>
        </div>
        <h1 className="text-3xl font-bold text-[var(--ink)]">Privacy Policy</h1>
        <p className="text-sm text-[var(--ink-secondary)]">Last updated: {new Date().toISOString().slice(0, 10)}</p>
        <div className="space-y-4 text-sm leading-relaxed text-[var(--ink-secondary)]">
          <p>
            TwinMind AI processes only website content explicitly verified and authorized by the
            domain owner. Each tenant&apos;s websites, knowledge chunks, conversations, analytics, and
            leads are strictly isolated per user and organization inside Neon PostgreSQL.
          </p>
          <p>
            Visitor contact details submitted through the embeddable chatbot widget are collected
            only after explicit visitor consent and stored solely for the connected business owner.
            Business owners can export or delete conversations and leads at any time and configure
            retention windows inside Account Settings.
          </p>
          <p>
            Payment details are handled directly by Stripe or Razorpay when configured. TwinMind AI
            never stores raw payment card numbers or CVV codes.
          </p>
        </div>
      </div>
    </div>
  );
}
