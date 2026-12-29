import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, btn } from "@/components/ui";
import { SetupClient, type CategoryRow, type EmployeeRow, type SalaryRecordRow, type TeamExpenseItem, type TeamRow } from "./setup-client";

export default async function ExpensesSetupPage() {
  await requireAdmin();
  const supabase = await createClient();

  const [teamsRes, empRes, salRes, catRes, fnExpRes] = await Promise.all([
    supabase
      .from("expense_teams")
      .select("*, expense_team_members(*)")
      .is("deleted_at", null)
      .order("name"),
    supabase
      .from("employees")
      .select("*")
      .is("deleted_at", null)
      .order("name"),
    supabase
      .from("employee_salary_records")
      .select("*, employees(name, role_title)")
      .order("year", { ascending: false })
      .order("month", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("expense_categories")
      .select("*")
      .is("deleted_at", null)
      .order("name"),
    supabase
      .from("function_expenses")
      .select("id, team_id, booking_id, category_name, assigned_to_name, amount, payment_date, payment_status, bookings(booking_no, customers(full_name))")
      .is("deleted_at", null)
      .order("payment_date", { ascending: false }),
  ]);

  const teamStats = new Map<string, { total: number; count: number; items: TeamExpenseItem[] }>();
  for (const row of fnExpRes.data ?? []) {
    if (!row.team_id) continue;
    const prev = teamStats.get(row.team_id) ?? { total: 0, count: 0, items: [] };
    const b = row.bookings as unknown as { booking_no: number; customers: { full_name: string } | null } | null;
    prev.total += Number(row.amount || 0);
    prev.count += 1;
    prev.items.push({
      id: row.id,
      booking_id: row.booking_id,
      booking_label: b ? `#${String(b.booking_no).padStart(3, "0")} ${b.customers?.full_name ?? ""}` : "Booking",
      category_name: row.category_name,
      assigned_to_name: row.assigned_to_name ?? null,
      amount: Number(row.amount || 0),
      payment_date: row.payment_date,
      payment_status: row.payment_status,
    });
    teamStats.set(row.team_id, prev);
  }

  const teams: TeamRow[] = ((teamsRes.data ?? []) as TeamRow[]).map((t) => ({
    ...t,
    expense_total: teamStats.get(t.id)?.total ?? 0,
    expense_count: teamStats.get(t.id)?.count ?? 0,
    expense_items: teamStats.get(t.id)?.items ?? [],
  }));

  const categories: CategoryRow[] = (catRes.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    scope: c.scope as "function" | "monthly" | "both",
    expense_type: c.expense_type === "quantity" ? "quantity" : "fixed",
    unit_name: c.unit_name ?? null,
    default_rate: c.default_rate !== null && c.default_rate !== undefined ? Number(c.default_rate) : null,
    is_active: Boolean(c.is_active),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expense Categories & Teams"
        subtitle="Admin-only configuration for cleaning teams, team heads, members, and fixed/quantity expense categories."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/expenses" className={btn.secondary}>
              Expense Dashboard
            </Link>
            <Link href="/admin/expenses/functions" className={btn.secondary}>
              Function Expenses
            </Link>
            <Link href="/admin/expenses/salaries" className={btn.royal}>
              Salary Management
            </Link>
          </div>
        }
      />

      <SetupClient
        teams={teams}
        employees={(empRes.data ?? []) as EmployeeRow[]}
        salaryRecords={(salRes.data ?? []) as SalaryRecordRow[]}
        categories={categories}
      />
    </div>
  );
}
