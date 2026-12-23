import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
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
    redirect("/login?next=/admin");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, role, is_suspended")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "admin" || profile.is_suspended) {
    redirect("/dashboard?error=forbidden");
  }

  return <AdminShell adminEmail={profile.email || user.email || ""}>{children}</AdminShell>;
}
