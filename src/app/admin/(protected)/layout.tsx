import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { getCurrentSessionUser } from "@/lib/auth/server";
import { ensureUserProfile, isAdminRole } from "@/lib/security/auth-guard";
import { isNeonAuthConfigured, isNeonDatabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isNeonAuthConfigured() || !isNeonDatabaseConfigured()) {
    redirect("/admin/login?setup=required");
  }

  const user = await getCurrentSessionUser();
  if (!user) {
    redirect("/admin/login?next=/admin");
  }

  const profile = await ensureUserProfile(user);
  if (!isAdminRole(profile.role) || profile.is_suspended) {
    redirect("/dashboard?error=forbidden");
  }

  return (
    <AdminShell adminEmail={profile.email || user.email} adminRole={profile.role}>
      {children}
    </AdminShell>
  );
}
