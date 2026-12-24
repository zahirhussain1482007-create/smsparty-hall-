import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireAdmin();
  const supabase = await createClient();

  const [notifRes, overdueRes] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, title, body, link, created_at")
      .eq("user_id", me.id)
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("assigned_to", me.id)
      .in("status", ["open", "in_progress"])
      .lt("due_at", new Date().toISOString()),
  ]);

  return (
    <AppShell
      user={{ name: me.full_name || me.email || "User", role: me.role }}
      notifications={notifRes.data ?? []}
      overdueCount={overdueRes.count ?? 0}
    >
      {children}
    </AppShell>
  );
}
