import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { subscriptions } from "@/db";
import { requireUser } from "@/lib/security/auth-guard";
import { mapSubscription } from "@/lib/db/mappers";

export async function POST() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { db, userId } = auth.ctx;
  const [current] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .limit(1);

  if (!current || current.plan === "free") {
    return NextResponse.json({ error: "You are already on the Free plan." }, { status: 400 });
  }

  const isLocalNoProvider = current.provider === "none";
  const [updated] = await db
    .update(subscriptions)
    .set(
      isLocalNoProvider
        ? { plan: "free", status: "active", cancelAtPeriodEnd: false, updatedAt: new Date() }
        : { cancelAtPeriodEnd: true, updatedAt: new Date() }
    )
    .where(eq(subscriptions.userId, userId))
    .returning();

  return NextResponse.json({
    subscription: mapSubscription(updated),
    message: isLocalNoProvider
      ? "Downgraded to Free plan."
      : "Cancellation scheduled for the end of your billing period.",
  });
}
