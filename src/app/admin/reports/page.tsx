import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, Metric, PageHeader, btn, inputCls, inr } from "@/components/ui";
import { MonthlyRevenueChart, type MonthlyMetricPoint } from "@/components/monthly-revenue-chart";
import { ConsolidatedPaymentsTable } from "@/components/consolidated-payments-table";
import { buildConsolidatedPayments } from "@/lib/payments";
import { ProfitReportsClient, type EventProfitRow, type ProfitPeriodRow, type VendorReportRow } from "./profit-reports-client";

export default async function ReportsPage({ searchParams }: {
  searchParams: Promise<{ month?: string; year?: string; from?: string; to?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();

  let from = sp.from ?? "";
  let to = sp.to ?? "";
  if (!from && !to && sp.year && sp.month) {
    const m = sp.month.padStart(2, "0");
    from = `${sp.year}-${m}-01`;
    const lastDay = new Date(Number(sp.year), Number(sp.month), 0).getDate();
    to = `${sp.year}-${m}-${String(lastDay).padStart(2, "0")}`;
  } else if (!from && !to && sp.year) {
    from = `${sp.year}-01-01`;
    to = `${sp.year}-12-31`;
  }

  let bq = supabase
    .from("bookings")
    .select("id, booking_no, event_category, start_at, total_amount, status, customers(full_name)")
    .is("deleted_at", null)
    .in("status", ["confirmed", "completed"]);
  if (from) bq = bq.gte("start_at", `${from}T00:00:00`);
  if (to) bq = bq.lte("start_at", `${to}T23:59:59`);

  let pq = supabase
    .from("payments")
    .select(`
      id, txn_no, booking_id, kind, amount, mode, txn_date, reference,
      bookings(booking_no, start_at),
      customers(full_name),
      recorder:profiles!payments_recorded_by_fkey(full_name)
    `)
    .order("txn_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (from) pq = pq.gte("txn_date", from);
  if (to) pq = pq.lte("txn_date", to);

  const [bookingsRes, balancesRes, paymentsRes, commRes, commPayRes, fnExpRes, salRes, moExpRes, vendorAgRes, vendorsRes] = await Promise.all([
    bq,
    supabase.from("booking_balances").select("booking_id, net_received, pending_balance"),
    pq,
    supabase.from("vendor_commissions").select("id, expected_amount, status").neq("status", "cancelled"),
    supabase.from("vendor_commission_payments").select("amount, received_on"),
    supabase.from("function_expenses").select("booking_id, category_name, amount, payment_status, payment_date, bookings(start_at)").is("deleted_at", null),
    supabase.from("employee_salary_records").select("month, year, amount, payment_status, payment_date, due_date"),
    supabase.from("monthly_expenses").select("category_name, month, year, amount, payment_status, payment_date").is("deleted_at", null),
    supabase.from("vendor_agreements").select("vendor_id, booking_id, agreed_vendor_amount, commission_amount, vendor_paid_amount, commission_received_amount, created_at"),
    supabase.from("vendors").select("id, name, category").is("deleted_at", null).order("name"),
  ]);

  const bookings = bookingsRes.data ?? [];
  const balMap = new Map((balancesRes.data ?? []).map((b) => [b.booking_id, Number(b.pending_balance)]));
  const netRecMap = new Map((balancesRes.data ?? []).map((b) => [b.booking_id, Number(b.net_received ?? 0)]));

  const confirmedBookingValue = bookings.reduce((s, b) => s + Number(b.total_amount), 0);
  const totalOutstanding = bookings.reduce((s, b) => s + Math.max(balMap.get(b.id) ?? Number(b.total_amount), 0), 0);

  const payments = paymentsRes.data ?? [];
  const totalPaymentsCollected = payments.reduce(
    (s, p) => s + (p.kind === "refund" ? -Number(p.amount) : Number(p.amount)),
    0,
  );

  // Filter expenses & vendor agreements by active date range
  const fnExpenses = (fnExpRes.data ?? []).filter((e) => {
    const b = e.bookings as unknown as { start_at?: string | null } | null;
    const d = b?.start_at ? b.start_at.slice(0, 10) : e.payment_date;
    return (!from || d >= from) && (!to || d <= to);
  });
  const salExpenses = (salRes.data ?? []).filter((s) => {
    const d = s.payment_date || s.due_date || `${s.year}-${String(s.month).padStart(2, "0")}-05`;
    return (!from || d >= from) && (!to || d <= to);
  });
  const moExpenses = (moExpRes.data ?? []).filter((m) => {
    const d = m.payment_date || `${m.year}-${String(m.month).padStart(2, "0")}-01`;
    return (!from || d >= from) && (!to || d <= to);
  });
  const vAgreements = (vendorAgRes.data ?? []).filter((a) => {
    const d = (a.created_at ?? "").slice(0, 10);
    return (!from || d >= from) && (!to || d <= to);
  });

  const functionExpensesIncurred = fnExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const functionExpensesPaid = fnExpenses.filter((e) => e.payment_status === "paid").reduce((s, e) => s + Number(e.amount || 0), 0);
  const salaryExpensesIncurred = salExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const salaryExpensesPaid = salExpenses.filter((e) => e.payment_status === "paid").reduce((s, e) => s + Number(e.amount || 0), 0);
  const otherMonthlyIncurred = moExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const otherMonthlyPaid = moExpenses.filter((e) => e.payment_status === "paid").reduce((s, e) => s + Number(e.amount || 0), 0);

  const vendorAgreedTotal = vAgreements.reduce((s, a) => s + Number(a.agreed_vendor_amount || 0), 0);
  const vendorPaidTotal = vAgreements.reduce((s, a) => s + Number(a.vendor_paid_amount || 0), 0);
  const vendorCommissionEarned = vAgreements.reduce((s, a) => s + Number(a.commission_amount || 0), 0);
  const vendorCommissionReceived = vAgreements.reduce((s, a) => s + Number(a.commission_received_amount || 0), 0);

  const netCashPosition =
    totalPaymentsCollected +
    vendorCommissionReceived -
    functionExpensesPaid -
    salaryExpensesPaid -
    otherMonthlyPaid -
    vendorPaidTotal;

  const accrualOperatingResult =
    confirmedBookingValue +
    vendorCommissionEarned -
    functionExpensesIncurred -
    salaryExpensesIncurred -
    otherMonthlyIncurred -
    vendorAgreedTotal;

  // Build Daily / Monthly / Yearly Profit rows
  const makeBucketMap = () => new Map<string, ProfitPeriodRow>();
  const addPeriod = (map: Map<string, ProfitPeriodRow>, key: string, label: string, patch: Partial<ProfitPeriodRow>) => {
    const cur = map.get(key) ?? {
      key,
      label,
      revenueCollected: 0,
      bookingValue: 0,
      functionExpenses: 0,
      salaryExpenses: 0,
      otherExpenses: 0,
      vendorPaid: 0,
      commissionReceived: 0,
      netCashPosition: 0,
    };
    cur.revenueCollected += patch.revenueCollected ?? 0;
    cur.bookingValue += patch.bookingValue ?? 0;
    cur.functionExpenses += patch.functionExpenses ?? 0;
    cur.salaryExpenses += patch.salaryExpenses ?? 0;
    cur.otherExpenses += patch.otherExpenses ?? 0;
    cur.vendorPaid += patch.vendorPaid ?? 0;
    cur.commissionReceived += patch.commissionReceived ?? 0;
    cur.netCashPosition =
      cur.revenueCollected +
      cur.commissionReceived -
      cur.functionExpenses -
      cur.salaryExpenses -
      cur.otherExpenses -
      cur.vendorPaid;
    map.set(key, cur);
  };

  const dailyMap = makeBucketMap();
  const monthlyMap = makeBucketMap();
  const yearlyMap = makeBucketMap();

  const pushAll = (dateStr: string, patch: Partial<ProfitPeriodRow>) => {
    if (!dateStr || dateStr.length < 10) return;
    const dKey = dateStr.slice(0, 10);
    const mKey = dateStr.slice(0, 7);
    const yKey = dateStr.slice(0, 4);
    addPeriod(dailyMap, dKey, dKey, patch);
    addPeriod(monthlyMap, mKey, new Date(`${mKey}-01`).toLocaleDateString("en-IN", { month: "short", year: "numeric" }), patch);
    addPeriod(yearlyMap, yKey, yKey, patch);
  };

  payments.forEach((p) => pushAll(p.txn_date, { revenueCollected: p.kind === "refund" ? -Number(p.amount) : Number(p.amount) }));
  bookings.forEach((b) => pushAll(b.start_at.slice(0, 10), { bookingValue: Number(b.total_amount) }));
  fnExpenses.forEach((e) => {
    const b = e.bookings as unknown as { start_at?: string | null } | null;
    pushAll(b?.start_at ? b.start_at.slice(0, 10) : e.payment_date, { functionExpenses: Number(e.amount || 0) });
  });
  salExpenses.forEach((s) => pushAll(s.payment_date || s.due_date || `${s.year}-${String(s.month).padStart(2, "0")}-05`, { salaryExpenses: Number(s.amount || 0) }));
  moExpenses.forEach((m) => pushAll(m.payment_date || `${m.year}-${String(m.month).padStart(2, "0")}-01`, { otherExpenses: Number(m.amount || 0) }));
  vAgreements.forEach((a) => pushAll((a.created_at ?? "").slice(0, 10), { vendorPaid: Number(a.vendor_paid_amount || 0), commissionReceived: Number(a.commission_received_amount || 0) }));

  const dailyRows = Array.from(dailyMap.values()).sort((a, b) => b.key.localeCompare(a.key)).slice(0, 31);
  const monthlyRows = Array.from(monthlyMap.values()).sort((a, b) => a.key.localeCompare(b.key));
  const yearlyRows = Array.from(yearlyMap.values()).sort((a, b) => b.key.localeCompare(a.key));

  // Event-wise Profit rows
  const fnByBooking = new Map<string, number>();
  fnExpenses.forEach((e) => fnByBooking.set(e.booking_id, (fnByBooking.get(e.booking_id) ?? 0) + Number(e.amount || 0)));
  const vAgreedByBooking = new Map<string, number>();
  const vCommByBooking = new Map<string, number>();
  vAgreements.forEach((a) => {
    vAgreedByBooking.set(a.booking_id, (vAgreedByBooking.get(a.booking_id) ?? 0) + Number(a.agreed_vendor_amount || 0));
    vCommByBooking.set(a.booking_id, (vCommByBooking.get(a.booking_id) ?? 0) + Number(a.commission_amount || 0));
  });

  const eventRows: EventProfitRow[] = bookings.map((b) => {
    const collected = netRecMap.get(b.id) ?? 0;
    const fnExp = fnByBooking.get(b.id) ?? 0;
    const vAgreed = vAgreedByBooking.get(b.id) ?? 0;
    const vComm = vCommByBooking.get(b.id) ?? 0;
    return {
      bookingId: b.id,
      bookingNo: b.booking_no,
      customer: (b.customers as unknown as { full_name: string } | null)?.full_name ?? "—",
      event: (b as unknown as { event_category?: string }).event_category ?? "Event",
      date: b.start_at,
      bookingValue: Number(b.total_amount),
      collected,
      functionExpenses: fnExp,
      vendorAgreed: vAgreed,
      commissionEarned: vComm,
      netCash: collected + vComm - fnExp - vAgreed,
    };
  });

  // Expense Category Breakdowns
  const fnCatMap = new Map<string, number>();
  fnExpenses.forEach((e) => fnCatMap.set(e.category_name, (fnCatMap.get(e.category_name) ?? 0) + Number(e.amount || 0)));
  const fnCategoryBreakdown = Array.from(fnCatMap.entries()).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));

  const moCatMap = new Map<string, number>();
  if (salaryExpensesIncurred > 0) moCatMap.set("Employee Salaries", salaryExpensesIncurred);
  moExpenses.forEach((m) => moCatMap.set(m.category_name, (moCatMap.get(m.category_name) ?? 0) + Number(m.amount || 0)));
  const monthlyCategoryBreakdown = Array.from(moCatMap.entries()).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));

  // Vendor Report rows (NO Net Payable)
  const vendorRows: VendorReportRow[] = (vendorsRes.data ?? []).map((v) => {
    const ags = vAgreements.filter((a) => a.vendor_id === v.id);
    return {
      id: v.id,
      name: v.name,
      category: v.category,
      bookingsCount: ags.length,
      totalAgreed: ags.reduce((s, a) => s + Number(a.agreed_vendor_amount || 0), 0),
      totalCommission: ags.reduce((s, a) => s + Number(a.commission_amount || 0), 0),
      totalPaid: ags.reduce((s, a) => s + Number(a.vendor_paid_amount || 0), 0),
      commissionReceived: ags.reduce((s, a) => s + Number(a.commission_received_amount || 0), 0),
    };
  });

  const totalVendorCommission = (commRes.data ?? []).reduce((s, c) => s + Number(c.expected_amount ?? 0), 0);
  const filteredCommPays = (commPayRes.data ?? []).filter(
    (cp) => (!from || cp.received_on >= from) && (!to || cp.received_on <= to),
  );
  const commissionPaid = filteredCommPays.reduce((s, p) => s + Number(p.amount), 0);
  const commissionPending = Math.max(totalVendorCommission - commissionPaid, 0);

  // Monthly trend graph
  const buckets = new Map<string, { rev: number; count: number; out: number; comm: number }>();
  const ensure = (m: string) => {
    if (!buckets.has(m)) buckets.set(m, { rev: 0, count: 0, out: 0, comm: 0 });
    return buckets.get(m)!;
  };
  payments.forEach((p) => {
    ensure(p.txn_date.slice(0, 7)).rev += p.kind === "refund" ? -Number(p.amount) : Number(p.amount);
  });
  bookings.forEach((b) => {
    const bucket = ensure(b.start_at.slice(0, 7));
    bucket.count += 1;
    bucket.out += Math.max(balMap.get(b.id) ?? Number(b.total_amount), 0);
  });
  filteredCommPays.forEach((cp) => {
    ensure(cp.received_on.slice(0, 7)).comm += Number(cp.amount);
  });

  const trendData: MonthlyMetricPoint[] = Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([m, v]) => ({
      month: m,
      label: new Date(`${m}-01`).toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      revenueCollected: Math.max(v.rev, 0),
      bookingCount: v.count,
      outstandingBalance: v.out,
      commission: v.comm,
    }));

  const consolidatedRows = buildConsolidatedPayments(
    bookings.map((b) => ({
      id: b.id,
      booking_no: b.booking_no,
      start_at: b.start_at,
      total_amount: Number(b.total_amount),
      customer_name: (b.customers as unknown as { full_name: string } | null)?.full_name ?? "—",
    })),
    payments.map((p) => ({
      id: p.id,
      txn_no: p.txn_no,
      booking_id: p.booking_id,
      kind: p.kind,
      amount: Number(p.amount),
      mode: p.mode,
      txn_date: p.txn_date,
      reference: p.reference,
      recorded_by: (p.recorder as unknown as { full_name: string } | null)?.full_name || "Staff",
    })),
  );

  const currentYear = new Date().getFullYear();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monthly Revenue Analysis & Full Payment History"
        subtitle="Admin-only financial report derived from actual Supabase transactions."
        action={<Link href="/admin" className={`${btn.secondary} print:hidden`}>Back to Dashboard</Link>}
      />

      {/* Filters: Month, Year, Custom Date Range */}
      <form className="flex flex-wrap items-end gap-3 rounded-lg border border-champagne/60 bg-white p-4 print:hidden">
        <div>
          <label className="mb-1 block text-xs text-muted">Month</label>
          <select name="month" defaultValue={sp.month ?? ""} className={`${inputCls} w-auto`}>
            <option value="">All Months</option>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={String(i + 1)}>
                {new Date(2026, i, 1).toLocaleDateString("en-IN", { month: "long" })}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted">Year</label>
          <select name="year" defaultValue={sp.year ?? ""} className={`${inputCls} w-auto`}>
            <option value="">All Years</option>
            {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted">From</label>
          <input type="date" name="from" defaultValue={sp.from ?? ""} className={`${inputCls} w-auto`} />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted">To</label>
          <input type="date" name="to" defaultValue={sp.to ?? ""} className={`${inputCls} w-auto`} />
        </div>
        <button className={btn.royal}>Apply Filters</button>
        {(sp.month || sp.year || sp.from || sp.to) && (
          <Link href="/admin/reports" className={btn.secondary}>Reset</Link>
        )}
      </form>

      {/* Section A: Monthly Revenue Analysis */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Metric label="Total Confirmed Booking Value" value={inr(confirmedBookingValue)} />
        <Metric label="Total Payments Collected" value={inr(totalPaymentsCollected)} />
        <Metric label="Total Outstanding Balance" value={inr(totalOutstanding)} />
        <Metric label="Total Vendor Commission" value={inr(totalVendorCommission)} />
        <Metric label="Commission Paid" value={inr(commissionPaid)} />
        <Metric label="Commission Pending" value={inr(commissionPending)} />
      </div>

      <Card title="A. Monthly Revenue & Booking Performance Trends">
        <MonthlyRevenueChart data={trendData} />
      </Card>

      {/* Section B: Profit Reporting (Revenue, Expenses, Vendors & Cash/Accrual Profit) */}
      <ProfitReportsClient
        summary={{
          confirmedBookingValue,
          customerReceived: totalPaymentsCollected,
          outstandingBalance: totalOutstanding,
          functionExpensesIncurred,
          functionExpensesPaid,
          salaryExpensesIncurred,
          salaryExpensesPaid,
          otherMonthlyIncurred,
          otherMonthlyPaid,
          vendorAgreedTotal,
          vendorPaidTotal,
          vendorCommissionEarned,
          vendorCommissionReceived,
          netCashPosition,
          accrualOperatingResult,
        }}
        dailyRows={dailyRows}
        monthlyRows={monthlyRows}
        yearlyRows={yearlyRows}
        eventRows={eventRows}
        fnCategoryBreakdown={fnCategoryBreakdown}
        monthlyCategoryBreakdown={monthlyCategoryBreakdown}
        vendorRows={vendorRows}
      />

      {/* Section C: Consolidated Full Payment History */}
      <Card title="Full Payment History (Consolidated per Booking)">
        <ConsolidatedPaymentsTable rows={consolidatedRows} showControls />
      </Card>
    </div>
  );
}
