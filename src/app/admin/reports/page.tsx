import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, Metric, PageHeader, btn, fmtDate, inputCls, inr } from "@/components/ui";
import { BarChart } from "@/components/charts";
import { BOOKING_STATUSES, EVENT_TYPES } from "@/lib/constants";
import { recordExpense } from "./actions";
import { ReportActions } from "./export-button";

export default async function ReportsPage({ searchParams }: {
  searchParams: Promise<{ from?: string; to?: string; hall?: string; status?: string; event?: string }>;
}) {
  const me = await requireStaff();
  const sp = await searchParams;
  const supabase = await createClient();

  let bq = supabase
    .from("bookings")
    .select("id, booking_no, hall_id, event_category, start_at, total_amount, status, halls(name), customers(full_name)")
    .is("deleted_at", null);
  if (sp.from) bq = bq.gte("start_at", `${sp.from}T00:00:00`);
  if (sp.to) bq = bq.lte("start_at", `${sp.to}T23:59:59`);
  if (sp.hall) bq = bq.eq("hall_id", sp.hall);
  if (sp.status) bq = bq.eq("status", sp.status);
  if (sp.event) bq = bq.eq("event_category", sp.event);

  let eq = supabase
    .from("expenses")
    .select("id, category, amount, spent_on, description")
    .is("deleted_at", null)
    .order("spent_on", { ascending: false });
  if (sp.from) eq = eq.gte("spent_on", sp.from);
  if (sp.to) eq = eq.lte("spent_on", sp.to);

  const [bookingsRes, balancesRes, paymentsRes, commRes, commPayRes, expensesRes, hallsRes] = await Promise.all([
    bq.order("start_at", { ascending: false }),
    supabase.from("booking_balances").select("booking_id, net_received, pending_balance"),
    supabase.from("payments").select("booking_id, kind, amount, txn_date"),
    supabase.from("vendor_commissions").select("id, expected_amount, status").neq("status", "cancelled"),
    supabase.from("vendor_commission_payments").select("amount, received_on"),
    eq,
    supabase.from("halls").select("id, name").is("deleted_at", null).order("name"),
  ]);

  const bookings = bookingsRes.data ?? [];
  const bookingIds = new Set(bookings.map((b) => b.id));
  const balMap = new Map((balancesRes.data ?? []).map((b) => [b.booking_id, b]));

  const bookingValue = bookings.filter((b) => b.status !== "cancelled").reduce((s, b) => s + Number(b.total_amount), 0);
  const filteredPayments = (paymentsRes.data ?? []).filter((p) => bookingIds.has(p.booking_id));
  const refunds = filteredPayments.filter((p) => p.kind === "refund").reduce((s, p) => s + Number(p.amount), 0);
  const paymentsReceived = filteredPayments.filter((p) => p.kind !== "refund").reduce((s, p) => s + Number(p.amount), 0);
  const outstanding = bookings
    .filter((b) => b.status !== "cancelled")
    .reduce((s, b) => s + Math.max(Number(balMap.get(b.id)?.pending_balance ?? b.total_amount), 0), 0);

  const commExpected = (commRes.data ?? []).reduce((s, c) => s + Number(c.expected_amount ?? 0), 0);
  const commCollected = (commPayRes.data ?? []).reduce((s, p) => s + Number(p.amount), 0);
  const commReceivable = Math.max(commExpected - commCollected, 0);

  const expenses = expensesRes.data ?? [];
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);

  // Monthly collections chart
  const monthMap = new Map<string, number>();
  filteredPayments.forEach((p) => {
    const m = p.txn_date.slice(0, 7);
    const delta = p.kind === "refund" ? -Number(p.amount) : Number(p.amount);
    monthMap.set(m, (monthMap.get(m) ?? 0) + delta);
  });
  const monthlyCollections = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, value]) => ({ label, value }));

  // Hall utilisation (count of confirmed/completed bookings)
  const hallCount = new Map<string, number>();
  bookings
    .filter((b) => b.status === "confirmed" || b.status === "completed")
    .forEach((b) => {
      const name = (b.halls as unknown as { name: string } | null)?.name ?? "Hall";
      hallCount.set(name, (hallCount.get(name) ?? 0) + 1);
    });
  const hallUtil = Array.from(hallCount.entries()).map(([label, value]) => ({ label, value }));

  const csvRows: string[][] = [
    ["Booking #", "Customer", "Hall", "Event", "Date", "Status", "Agreed Value", "Net Received", "Pending Balance"],
    ...bookings.map((b) => {
      const bal = balMap.get(b.id);
      return [
        String(b.booking_no),
        (b.customers as unknown as { full_name: string } | null)?.full_name ?? "",
        (b.halls as unknown as { name: string } | null)?.name ?? "",
        b.event_category,
        b.start_at.slice(0, 10),
        b.status,
        String(b.total_amount),
        String(bal?.net_received ?? 0),
        String(bal?.pending_balance ?? b.total_amount),
      ];
    }),
  ];

  return (
    <>
      <PageHeader
        title="Revenue & Reports"
        subtitle="Booking value, cash collections, receivables, commissions, refunds, and expenses."
        action={<ReportActions csvRows={csvRows} filename={`sms-party-hall-report-${new Date().toISOString().slice(0, 10)}.csv`} />}
      />

      <form className="mb-6 flex flex-wrap gap-2 print:hidden">
        <input type="date" name="from" defaultValue={sp.from ?? ""} className={`${inputCls} w-auto`} aria-label="From date" />
        <input type="date" name="to" defaultValue={sp.to ?? ""} className={`${inputCls} w-auto`} aria-label="To date" />
        <select name="hall" defaultValue={sp.hall ?? ""} className={`${inputCls} w-auto`} aria-label="Hall">
          <option value="">All halls</option>
          {(hallsRes.data ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
        </select>
        <select name="status" defaultValue={sp.status ?? ""} className={`${inputCls} w-auto`} aria-label="Booking status">
          <option value="">All statuses</option>
          {BOOKING_STATUSES.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
        </select>
        <select name="event" defaultValue={sp.event ?? ""} className={`${inputCls} w-auto`} aria-label="Event type">
          <option value="">All events</option>
          {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <button className={btn.royal}>Apply Filters</button>
      </form>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Hall Booking Value" value={inr(bookingValue)} hint="Agreed total (non-cancelled)" />
        <Metric label="Customer Payments Received" value={inr(paymentsReceived)} hint="Gross receipts" />
        <Metric label="Customer Outstanding" value={inr(outstanding)} hint="Receivable balance" />
        <Metric label="Refunds Issued" value={inr(refunds)} />
        <Metric label="Commission Receivable" value={inr(commReceivable)} hint="Expected, uncollected" />
        <Metric label="Commission Collected" value={inr(commCollected)} hint="Actual vendor payouts" />
        <Metric label="Business Expenses" value={inr(totalExpenses)} />
        <Metric
          label="Net Cash Position"
          value={inr(paymentsReceived - refunds + commCollected - totalExpenses)}
          hint="Collections − refunds + commissions − expenses"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Monthly Booking Collections">
          <BarChart data={monthlyCollections} color="#3c1e4b" emptyTitle="No payment collections yet" />
        </Card>
        <Card title="Hall Utilisation (Confirmed & Completed)">
          <BarChart data={hallUtil} color="#e3c22a" isCurrency={false} emptyTitle="No confirmed bookings yet" />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {me.role === "admin" && (
          <Card title="Record Business Expense" className="print:hidden">
            <form action={recordExpense} className="space-y-3">
              <input name="category" placeholder="Category (e.g. Housekeeping, Utilities) *" required className={inputCls} />
              <div className="grid grid-cols-2 gap-2">
                <input name="amount" type="number" min={1} step="0.01" placeholder="Amount (₹) *" required className={inputCls} />
                <input name="spent_on" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inputCls} />
              </div>
              <textarea name="description" rows={2} placeholder="Description" className={inputCls} />
              <button className={`${btn.primary} w-full`}>Save Expense</button>
            </form>
          </Card>
        )}

        <Card title="Recorded Expenses" className={me.role === "admin" ? "lg:col-span-2" : "lg:col-span-3"}>
          {expenses.length ? (
            <ul className="divide-y divide-champagne/40 text-sm">
              {expenses.map((e) => (
                <li key={e.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium">{e.category}</p>
                    <p className="text-xs text-muted">{fmtDate(e.spent_on)}{e.description ? ` · ${e.description}` : ""}</p>
                  </div>
                  <span className="money text-danger">{inr(Number(e.amount))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No expenses recorded" hint="Actual business expenses recorded by admins appear here." />
          )}
        </Card>
      </div>
    </>
  );
}
