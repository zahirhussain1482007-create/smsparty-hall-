import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, Metric, PageHeader, btn, inputCls, inr } from "@/components/ui";
import { MonthlyRevenueChart, type MonthlyMetricPoint } from "@/components/monthly-revenue-chart";
import { ConsolidatedPaymentsTable } from "@/components/consolidated-payments-table";
import { buildConsolidatedPayments } from "@/lib/payments";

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
    .select("id, booking_no, start_at, total_amount, status, customers(full_name)")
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

  const [bookingsRes, balancesRes, paymentsRes, commRes, commPayRes] = await Promise.all([
    bq,
    supabase.from("booking_balances").select("booking_id, pending_balance"),
    pq,
    supabase.from("vendor_commissions").select("id, expected_amount, status").neq("status", "cancelled"),
    supabase.from("vendor_commission_payments").select("amount, received_on"),
  ]);

  const bookings = bookingsRes.data ?? [];
  const balMap = new Map((balancesRes.data ?? []).map((b) => [b.booking_id, Number(b.pending_balance)]));

  const confirmedBookingValue = bookings.reduce((s, b) => s + Number(b.total_amount), 0);
  const totalOutstanding = bookings.reduce((s, b) => s + Math.max(balMap.get(b.id) ?? Number(b.total_amount), 0), 0);

  const payments = paymentsRes.data ?? [];
  const totalPaymentsCollected = payments.reduce(
    (s, p) => s + (p.kind === "refund" ? -Number(p.amount) : Number(p.amount)),
    0,
  );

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

      {/* Section B: Consolidated Full Payment History */}
      <Card title="B. Full Payment History (Consolidated per Booking)">
        <ConsolidatedPaymentsTable rows={consolidatedRows} showControls />
      </Card>
    </div>
  );
}
