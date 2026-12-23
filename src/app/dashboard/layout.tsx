import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types/database";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/login?setup=required");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/dashboard");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, full_name, role, is_suspended")
    .eq("id", user.id)
    .single();

  if (!profile || profile.is_suspended) {
    redirect("/login");
  }

  return (
    <DashboardShell
      userEmail={profile.email || user.email || ""}
      userName={profile.full_name || "User"}
      role={(profile.role as UserRole) || "user"}
    >
      {children}
    </DashboardShell>
  );
}
