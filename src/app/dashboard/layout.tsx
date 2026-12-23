import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getCurrentSessionUser } from "@/lib/auth/server";
import { ensureUserProfile } from "@/lib/security/auth-guard";
import { isNeonAuthConfigured, isNeonDatabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isNeonAuthConfigured() || !isNeonDatabaseConfigured()) {
    redirect("/login?setup=required");
  }

  const user = await getCurrentSessionUser();
  if (!user) {
    redirect("/login?next=/dashboard");
  }

  const profile = await ensureUserProfile(user);
  if (profile.is_suspended) {
    redirect("/login");
  }

  return (
    <DashboardShell
      userEmail={profile.email || user.email}
      userName={profile.full_name || "User"}
      role={profile.role}
    >
      {children}
    </DashboardShell>
  );
}
