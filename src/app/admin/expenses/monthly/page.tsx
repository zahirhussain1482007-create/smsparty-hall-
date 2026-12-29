import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, btn } from "@/components/ui";
import { MonthlyExpensesClient, type MonthlyExpenseRow } from "./monthly-expenses-client";

export default async function MonthlyExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();

  const [expRes, catRes] = await Promise.all([
    supabase
      .from("monthly_expenses")
      .select("*")
      .is("deleted_at", null)
      .order("year", { ascending: false })
      .order("month", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("expense_categories")
      .select("id, name, scope")
      .in("scope", ["monthly", "both"])
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("name"),
  ]);

  const rawRows = (expRes.data ?? []) as MonthlyExpenseRow[];
  const rows: MonthlyExpenseRow[] = await Promise.all(
    rawRows.map(async (r) => {
      if (!r.proof_path) return r;
      const { data } = await supabase.storage
        .from("expense-proofs")
        .createSignedUrl(r.proof_path, 3600);
      return { ...r, proof_url: data?.signedUrl ?? null };
    })
  );

  const selectedMonth = sp.month ? Number(sp.month) : 0;
  const selectedYear = sp.year ? Number(sp.year) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Other Monthly Expenses"
        subtitle="Track electricity bills, utilities, and non-salary recurring overheads"
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/expenses/salaries" className={btn.primary}>
              Salary Management
            </Link>
            <Link href="/admin/expenses" className={btn.secondary}>
              Expense Dashboard
            </Link>
            <Link href="/admin/expenses/setup" className={btn.royal}>
              Categories &amp; Teams
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-champagne/60 bg-ivory px-4 py-3 text-xs text-plum">
        <span>
          <strong>Note:</strong> Recurring employee salaries are managed automatically in{" "}
          <Link href="/admin/expenses/salaries" className="font-semibold underline">
            Salary Management
          </Link>{" "}
          and synchronized with the Expense Dashboard to prevent duplicate accounting.
        </span>
      </div>

      <MonthlyExpensesClient
        initialRows={rows}
        categories={catRes.data ?? []}
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
      />
    </div>
  );
}
