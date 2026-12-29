import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, btn } from "@/components/ui";
import { ensureRecurringSalaries } from "../actions";
import { SalariesClient, type RecurringEmployee, type RecurringSalaryRecord } from "./salaries-client";

export default async function SalaryManagementPage() {
  await requireAdmin();

  // Catch up any missed monthly salary records before loading
  await ensureRecurringSalaries();

  const supabase = await createClient();
  const [empRes, recRes] = await Promise.all([
    supabase
      .from("employees")
      .select("id, name, role_title, department, phone, monthly_salary, salary_due_day, payment_mode_preference, joining_date, is_active, created_at")
      .is("deleted_at", null)
      .order("name"),
    supabase
      .from("employee_salary_records")
      .select("id, employee_id, month, year, amount, due_date, payment_date, payment_mode, payment_status, transaction_reference, notes, employees(name, role_title, department)")
      .order("year", { ascending: false })
      .order("month", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  const countByEmp = new Map<string, number>();
  for (const r of recRes.data ?? []) {
    countByEmp.set(r.employee_id, (countByEmp.get(r.employee_id) ?? 0) + 1);
  }

  const employees: RecurringEmployee[] = (empRes.data ?? []).map((e) => ({
    id: e.id,
    name: e.name,
    role_title: e.role_title,
    department: e.department ?? null,
    phone: e.phone ?? null,
    monthly_salary: Number(e.monthly_salary || 0),
    salary_due_day: Number(e.salary_due_day ?? 5),
    payment_mode_preference: e.payment_mode_preference ?? "bank_transfer",
    joining_date: e.joining_date ?? (e.created_at ? e.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10)),
    is_active: Boolean(e.is_active),
    record_count: countByEmp.get(e.id) ?? 0,
  }));

  const records: RecurringSalaryRecord[] = (recRes.data ?? []).map((r) => ({
    id: r.id,
    employee_id: r.employee_id,
    month: r.month,
    year: r.year,
    amount: Number(r.amount || 0),
    due_date: r.due_date ?? null,
    payment_date: r.payment_date ?? null,
    payment_mode: r.payment_mode ?? "bank_transfer",
    payment_status: r.payment_status === "paid" ? "paid" : "pending",
    transaction_reference: r.transaction_reference ?? null,
    notes: r.notes ?? null,
    employees: (r.employees as unknown as { name: string; role_title: string; department: string | null } | null) ?? null,
  }));

  const now = new Date();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Salary Management"
        subtitle="One-time employee configuration with automatic monthly recurring salary generation & payment tracking."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/expenses" className={btn.secondary}>
              Expense Dashboard
            </Link>
            <Link href="/admin/expenses/monthly" className={btn.secondary}>
              Other Monthly Expenses
            </Link>
          </div>
        }
      />

      <SalariesClient
        employees={employees}
        records={records}
        initialMonth={now.getMonth() + 1}
        initialYear={now.getFullYear()}
      />
    </div>
  );
}
