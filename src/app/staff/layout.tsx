import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StaffShell } from "@/components/staff-shell";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  if (me.role !== "employee") redirect("/login?next=/staff&error=staff_only");

  const supabase = await createClient();

  const [overdueRes, balancesRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .in("status", ["open", "in_progress"])
      .lt("due_at", new Date().toISOString()),
    supabase
      .from("booking_balances")
      .select("booking_id", { count: "exact", head: true })
      .gt("pending_balance", 0),
  ]);

  return (
    <StaffShell
      user={{ name: me.full_name || me.email || "Staff", role: me.role }}
      overdueReminders={overdueRes.count ?? 0}
      pendingPaymentsCount={balancesRes.count ?? 0}
    >
      {children}
    </StaffShell>
  );
}
