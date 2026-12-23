import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { adminLogs, profiles, subscriptions } from "@/db";
import { requireAdmin } from "@/lib/security/auth-guard";
import { adminUpdateSubscriptionSchema } from "@/lib/validation/schemas";
import { mapSubscription } from "@/lib/db/mappers";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const rows = await auth.ctx.db
    .select({
      subscription: subscriptions,
      profileEmail: profiles.email,
      profileFullName: profiles.fullName,
    })
    .from(subscriptions)
    .leftJoin(profiles, eq(subscriptions.userId, profiles.id))
    .orderBy(desc(subscriptions.updatedAt))
    .limit(200);

  return NextResponse.json({
    subscriptions: rows.map((r) => ({
      ...mapSubscription(r.subscription),
      profiles: {
        email: r.profileEmail || undefined,
        full_name: r.profileFullName || undefined,
      },
    })),
  });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const userId = body?.userId;
  const parsed = adminUpdateSubscriptionSchema.safeParse(body);
  if (!userId || !parsed.success) {
    return NextResponse.json({ error: "Invalid subscription update payload." }, { status: 400 });
  }

  const [updated] = await auth.ctx.db
    .update(subscriptions)
    .set({
      plan: parsed.data.plan,
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.userId, String(userId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Subscription not found." }, { status: 404 });
  }

  await auth.ctx.db.insert(adminLogs).values({
    actorId: auth.ctx.userId,
    action: "subscription.updated",
    targetType: "subscription",
    targetId: String(userId),
    severity: "info",
    details: parsed.data,
  });

  return NextResponse.json({ subscription: mapSubscription(updated) });
}
