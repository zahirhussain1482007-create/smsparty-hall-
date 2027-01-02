import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, Metric, PageHeader, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { BarChart } from "@/components/charts";
import { PAYMENT_MODES, isBankPaymentMode, paymentModeLabel } from "@/lib/constants";
import { ensureRecurringSalaries } from "./actions";

export default async function ExpenseDashboardPage({ searchParams }: {
  searchParams: Promise<{
    q?: string;
    from?: string;
    to?: string;
    month?: string;
    year?: string;
    category?: string;
    status?: string;
    mode?: string;
    booking?: string;
  }>;
}) {
  await requireAdmin();
  await ensureRecurringSalaries();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const supabase = await createClient();

  const [fnRes, moRes, salRes, catsRes, bookingsRes] = await Promise.all([
    supabase
      .from("function_expenses")
      .select("id, booking_id, category_name, assigned_to_name, amount, payment_date, payment_mode, payment_status, bookings(booking_no, start_at, customers(full_name))")
      .is("deleted_at", null)
      .order("payment_date", { ascending: false }),
    supabase
      .from("monthly_expenses")
      .select("id, category_name, payee_name, month, year, amount, payment_date, payment_mode, payment_status")
      .is("deleted_at", null)
      .order("year", { ascending: false })
      .order("month", { ascending: false }),
    supabase
      .from("employee_salary_records")
      .select("id, month, year, amount, payment_date, due_date, payment_mode, payment_status, employees(name, role_title)")
      .order("year", { ascending: false })
      .order("month", { ascending: false }),
    supabase.from("expense_categories").select("id, name").is("deleted_at", null).order("name"),
    supabase.from("bookings").select("id, booking_no, customers(full_name)").is("deleted_at", null).order("booking_no", { ascending: false }).limit(100),
  ]);

  const matchMode = (m?: string | null) => {
    if (!sp.mode) return true;
    const mode = m || "cash";
    if (sp.mode === "bank_all") return isBankPaymentMode(mode);
    return mode === sp.mode;
  };

  const fnAll = (fnRes.data ?? []).filter((e) => {
    const b = e.bookings as unknown as { start_at?: string | null } | null;
    const fnDate = b?.start_at ? b.start_at.slice(0, 10) : e.payment_date;
    if (sp.from && fnDate < sp.from) return false;
    if (sp.to && fnDate > sp.to) return false;
    if (sp.month && Number(fnDate.slice(5, 7)) !== Number(sp.month)) return false;
    if (sp.year && Number(fnDate.slice(0, 4)) !== Number(sp.year)) return false;
    if (sp.category && e.category_name !== sp.category) return false;
    if (sp.status && e.payment_status !== sp.status) return false;
    if (!matchMode(e.payment_mode)) return false;
    if (sp.booking && e.booking_id !== sp.booking) return false;
    if (q && !(e.assigned_to_name ?? "").toLowerCase().includes(q) && !e.category_name.toLowerCase().includes(q)) return false;
    return true;
  });

  const moAll = (moRes.data ?? []).filter((e) => {
    if (sp.booking) return false; // Booking filter applies to function expenses
    const ym = `${e.year}-${String(e.month).padStart(2, "0")}-01`;
    if (sp.from && (e.payment_date ? e.payment_date < sp.from : ym < sp.from)) return false;
    if (sp.to && (e.payment_date ? e.payment_date > sp.to : ym > sp.to)) return false;
    if (sp.month && e.month !== Number(sp.month)) return false;
    if (sp.year && e.year !== Number(sp.year)) return false;
    if (sp.category && e.category_name !== sp.category) return false;
    if (sp.status && e.payment_status !== sp.status) return false;
    if (!matchMode(e.payment_mode)) return false;
    if (q && !e.payee_name.toLowerCase().includes(q) && !e.category_name.toLowerCase().includes(q)) return false;
    return true;
  });

  const salAll = (salRes.data ?? []).filter((e) => {
    if (sp.booking) return false;
    const ym = `${e.year}-${String(e.month).padStart(2, "0")}-01`;
    const dateRef = e.payment_date || e.due_date || ym;
    if (sp.from && dateRef < sp.from) return false;
    if (sp.to && dateRef > sp.to) return false;
    if (sp.month && e.month !== Number(sp.month)) return false;
    if (sp.year && e.year !== Number(sp.year)) return false;
    if (sp.category && !/salary/i.test(sp.category)) return false;
    if (sp.status && e.payment_status !== sp.status) return false;
    if (!matchMode(e.payment_mode)) return false;
    if (q) {
      const emp = e.employees as unknown as { name: string; role_title: string } | null;
      if (!(emp?.name ?? "").toLowerCase().includes(q) && !(emp?.role_title ?? "").toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const totalFunction = fnAll.reduce((s, e) => s + Number(e.amount), 0);
  const totalSalaries = salAll.reduce((s, e) => s + Number(e.amount), 0);
  const totalOtherMonthly = moAll.reduce((s, e) => s + Number(e.amount), 0);
  const totalExpenses = totalFunction + totalSalaries + totalOtherMonthly;

  const paidExpenses =
    fnAll.filter((e) => e.payment_status === "paid").reduce((s, e) => s + Number(e.amount), 0) +
    moAll.filter((e) => e.payment_status === "paid").reduce((s, e) => s + Number(e.amount), 0) +
    salAll.filter((e) => e.payment_status === "paid").reduce((s, e) => s + Number(e.amount), 0);
  const pendingExpenses =
    fnAll.filter((e) => e.payment_status === "pending").reduce((s, e) => s + Number(e.amount), 0) +
    moAll.filter((e) => e.payment_status === "pending").reduce((s, e) => s + Number(e.amount), 0) +
    salAll.filter((e) => e.payment_status === "pending").reduce((s, e) => s + Number(e.amount), 0);

  // Trend by YYYY-MM (Function expenses use function date)
  const monthMap = new Map<string, number>();
  fnAll.forEach((e) => {
    const b = e.bookings as unknown as { start_at?: string | null } | null;
    const k = (b?.start_at ? b.start_at.slice(0, 7) : e.payment_date.slice(0, 7));
    monthMap.set(k, (monthMap.get(k) ?? 0) + Number(e.amount));
  });
  moAll.forEach((e) => {
    const k = `${e.year}-${String(e.month).padStart(2, "0")}`;
    monthMap.set(k, (monthMap.get(k) ?? 0) + Number(e.amount));
  });
  salAll.forEach((e) => {
    const k = `${e.year}-${String(e.month).padStart(2, "0")}`;
    monthMap.set(k, (monthMap.get(k) ?? 0) + Number(e.amount));
  });
  const trendData = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([label, value]) => ({ label, value }));

  // Category Breakdown
  const catMap = new Map<string, number>();
  fnAll.forEach((e) => catMap.set(e.category_name, (catMap.get(e.category_name) ?? 0) + Number(e.amount)));
  moAll.forEach((e) => catMap.set(e.category_name, (catMap.get(e.category_name) ?? 0) + Number(e.amount)));
  salAll.forEach((e) => catMap.set("Employee Salaries", (catMap.get("Employee Salaries") ?? 0) + Number(e.amount)));
  const categoryData = Array.from(catMap.entries())
    .sort(([, a], [, b]) => b - a)
    .map(([label, value]) => ({ label, value }));

  // Function-wise comparison
  const fnBookingMap = new Map<string, { label: string; value: number }>();
  fnAll.forEach((e) => {
    const b = e.bookings as unknown as { booking_no: number; customers: { full_name: string } | null } | null;
    const label = b ? `#${b.booking_no} ${b.customers?.full_name ?? ""}` : "Booking";
    const cur = fnBookingMap.get(e.booking_id) ?? { label, value: 0 };
    cur.value += Number(e.amount);
    fnBookingMap.set(e.booking_id, cur);
  });
  const functionComparison = Array.from(fnBookingMap.values()).sort((a, b) => b.value - a.value);

  const recentTxns = [
    ...fnAll.map((e) => ({
      id: `fn-${e.id}`,
      kind: "Function",
      category: e.category_name,
      party: e.assigned_to_name || "—",
      date: e.payment_date,
      mode: e.payment_mode || "cash",
      amount: Number(e.amount),
      status: e.payment_status,
      href: `/admin/expenses/functions?booking=${e.booking_id}`,
    })),
    ...moAll.map((e) => ({
      id: `mo-${e.id}`,
      kind: "Monthly",
      category: e.category_name,
      party: e.payee_name,
      date: e.payment_date || `${e.year}-${String(e.month).padStart(2, "0")}-01`,
      mode: e.payment_mode || "cash",
      amount: Number(e.amount),
      status: e.payment_status,
      href: `/admin/expenses/monthly?month=${e.month}&year=${e.year}`,
    })),
    ...salAll.map((e) => {
      const emp = e.employees as unknown as { name: string; role_title: string } | null;
      return {
        id: `sal-${e.id}`,
        kind: "Salary",
        category: "Employee Salary",
        party: emp ? `${emp.name} (${emp.role_title})` : "Employee",
        date: e.payment_date || e.due_date || `${e.year}-${String(e.month).padStart(2, "0")}-05`,
        mode: e.payment_mode || "bank_transfer",
        amount: Number(e.amount),
        status: e.payment_status,
        href: "/admin/expenses/salaries",
      };
    }),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 12);

  const currentYear = new Date().getFullYear();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expense Dashboard"
        subtitle="Admin-only overview of Function Expenses, Monthly Overheads, Recurring Salaries, and Pending Payments."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/expenses/functions" className={btn.primary}>Function Expenses</Link>
            <Link href="/admin/expenses/salaries" className={btn.royal}>Salary Management</Link>
            <Link href="/admin/expenses/monthly" className={btn.secondary}>Other Monthly</Link>
            <Link href="/admin/expenses/setup" className={btn.secondary}>Categories &amp; Teams</Link>
          </div>
        }
      />

      {/* Filters */}
      <form className="flex flex-wrap items-end gap-2.5 rounded-xl border border-champagne/50 bg-white/90 p-4 shadow-xs">
        <div>
          <label className="mb-1 block text-[11px] text-muted">Search Name / Category</label>
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Payee, person, category..." className={`${inputCls} w-44 py-1.5 text-xs`} />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-muted">From</label>
          <input type="date" name="from" defaultValue={sp.from ?? ""} className={`${inputCls} w-auto py-1.5 text-xs`} />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-muted">To</label>
          <input type="date" name="to" defaultValue={sp.to ?? ""} className={`${inputCls} w-auto py-1.5 text-xs`} />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-muted">Month</label>
          <select name="month" defaultValue={sp.month ?? ""} className={`${inputCls} w-auto py-1.5 text-xs`}>
            <option value="">All</option>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={String(i + 1)}>
                {new Date(2026, i, 1).toLocaleDateString("en-IN", { month: "short" })}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-muted">Year</label>
          <select name="year" defaultValue={sp.year ?? ""} className={`${inputCls} w-auto py-1.5 text-xs`}>
            <option value="">All</option>
            {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-muted">Category</label>
          <select name="category" defaultValue={sp.category ?? ""} className={`${inputCls} w-auto py-1.5 text-xs`}>
            <option value="">All Categories</option>
            {(catsRes.data ?? []).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-muted">Status</label>
          <select name="status" defaultValue={sp.status ?? ""} className={`${inputCls} w-auto py-1.5 text-xs`}>
            <option value="">All</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-muted">Payment Method</label>
          <select name="mode" defaultValue={sp.mode ?? ""} className={`${inputCls} w-auto py-1.5 text-xs`}>
            <option value="">All Methods</option>
            <option value="bank_all">Bank / Digital</option>
            {PAYMENT_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-muted">Booking</label>
          <select name="booking" defaultValue={sp.booking ?? ""} className={`${inputCls} w-auto py-1.5 text-xs`}>
            <option value="">All Bookings</option>
            {(bookingsRes.data ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                #{b.booking_no} {(b.customers as unknown as { full_name: string } | null)?.full_name}
              </option>
            ))}
          </select>
        </div>
        <button className={`${btn.royal} py-1.5 text-xs`}>Apply</button>
        {(sp.q || sp.from || sp.to || sp.month || sp.year || sp.category || sp.status || sp.mode || sp.booking) && (
          <Link href="/admin/expenses" className={`${btn.secondary} py-1.5 text-xs`}>Reset</Link>
        )}
      </form>

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Metric label="Function Expenses" value={inr(totalFunction)} />
        <Metric label="Total Salaries" value={inr(totalSalaries)} />
        <Metric label="Other Monthly" value={inr(totalOtherMonthly)} />
        <Metric label="Total Monthly Expenses" value={inr(totalExpenses)} />
        <Metric label="Expenses Paid" value={inr(paidExpenses)} />
        <Metric label="Expenses Pending" value={inr(pendingExpenses)} />
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Monthly Expense Trend">
          <BarChart data={trendData} color="#302039" emptyTitle="No expense trend data yet" />
        </Card>
        <Card title="Category Breakdown">
          <BarChart data={categoryData} color="#D6B875" emptyTitle="No category expenses yet" />
        </Card>
        <Card title="Function-wise Comparison">
          <BarChart data={functionComparison} color="#50365F" emptyTitle="No function expenses yet" />
        </Card>
      </div>

      {/* Recent Expense Transactions */}
      <Card title="Recent Expense Transactions" className="overflow-hidden !p-0">
        {!recentTxns.length ? (
          <EmptyState title="No expense records yet" hint="Record Function or Monthly expenses to track them here." />
        ) : (
          <div className="overflow-x-auto">
            <table className={`${tableCls.table} min-w-[680px]`}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Type</th>
                  <th className={tableCls.th}>Category</th>
                  <th className={tableCls.th}>Assigned / Payee</th>
                  <th className={tableCls.th}>Date</th>
                  <th className={tableCls.th}>Payment Method</th>
                  <th className={`${tableCls.th} text-right`}>Amount</th>
                  <th className={`${tableCls.th} text-center`}>Status</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {recentTxns.map((t) => (
                  <tr key={t.id} className={tableCls.tr}>
                    <td className={tableCls.td}>
                      <Link href={t.href} className="font-semibold text-royal hover:underline">{t.kind}</Link>
                    </td>
                    <td className={`${tableCls.td} font-medium`}>{t.category}</td>
                    <td className={`${tableCls.td} text-muted`}>{t.party}</td>
                    <td className={`${tableCls.td} text-muted`}>{fmtDate(t.date)}</td>
                    <td className={tableCls.td}>
                      <span className="rounded bg-plum/10 px-2 py-0.5 text-xs font-medium text-plum">
                        {paymentModeLabel(t.mode)}
                      </span>
                    </td>
                    <td className={`${tableCls.td} money text-right font-bold`}>{inr(t.amount)}</td>
                    <td className={`${tableCls.td} text-center`}>
                      <span className={t.status === "paid" ? "rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-[#16834A]" : "rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800"}>
                        {t.status === "paid" ? "Paid" : "Pending"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
