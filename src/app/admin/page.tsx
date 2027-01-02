import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  CalendarDays,
  IndianRupee,
  Landmark,
  MessageSquarePlus,
  Search,
  Store,
  Wallet,
} from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, Metric, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { BarChart } from "@/components/charts";
import { MonthlyRevenueChart, type MonthlyMetricPoint } from "@/components/monthly-revenue-chart";
import { ConsolidatedPaymentsTable } from "@/components/consolidated-payments-table";
import { buildConsolidatedPayments, computePaymentCollectionSummary } from "@/lib/payments";

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; from?: string; to?: string }>;
}) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const from = (sp.from ?? "").trim();
  const to = (sp.to ?? "").trim();
  const supabase = await createClient();

  const now = new Date();
  const monthPrefix = now.toISOString().slice(0, 7);
  const monthStartIso = `${monthPrefix}-01T00:00:00`;
  const nowIso = now.toISOString();

  const [
    totalEnqRes,
    monthEnqRes,
    activeBookingsRes,
    cancelledCountRes,
    balancesRes,
    paymentsRes,
    commissionsRes,
    commPaymentsRes,
    vendorAgreementsRes,
    upcomingRes,
  ] = await Promise.all([
    supabase.from("enquiries").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase
      .from("enquiries")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .gte("created_at", monthStartIso),
    supabase
      .from("bookings")
      .select("id, booking_no, customer_id, event_category, start_at, total_amount, status, customers(full_name)")
      .is("deleted_at", null)
      .neq("status", "cancelled")
      .order("start_at", { ascending: true }),
    supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("status", "cancelled"),
    supabase.from("booking_balances").select("booking_id, net_received, pending_balance"),
    supabase
      .from("payments")
      .select("id, txn_no, booking_id, kind, amount, mode, txn_date, reference, recorder:profiles!payments_recorded_by_fkey(full_name)")
      .order("txn_no", { ascending: true }),
    supabase.from("vendor_commissions").select("id, expected_amount, status").neq("status", "cancelled"),
    supabase.from("vendor_commission_payments").select("commission_id, amount, received_on"),
    supabase.from("vendor_agreements").select("commission_amount, commission_received_amount, commission_status").neq("commission_status", "cancelled"),
    supabase
      .from("bookings")
      .select("id, booking_no, event_category, start_at, end_at, status, customers(full_name), halls(name)")
      .is("deleted_at", null)
      .in("status", ["confirmed", "completed"])
      .gte("start_at", nowIso)
      .order("start_at", { ascending: true })
      .limit(5),
  ]);

  const totalEnquiries = totalEnqRes.count ?? 0;
  const monthlyEnquiries = monthEnqRes.count ?? 0;
  const cancelledBookingsCount = cancelledCountRes.count ?? 0;

  const activeBookings = activeBookingsRes.data ?? [];
  const confirmedBookings = activeBookings.filter((b) => b.status === "confirmed");
  const totalConfirmedBookings = confirmedBookings.length;
  const monthlyConfirmedBookings = confirmedBookings.filter((b) => b.start_at.startsWith(monthPrefix)).length;

  const balMap = new Map(
    (balancesRes.data ?? []).map((b) => [
      b.booking_id,
      { net: Number(b.net_received), pending: Number(b.pending_balance) },
    ]),
  );

  const totalOutstanding = confirmedBookings.reduce((sum, b) => {
    const pend = balMap.get(b.id)?.pending ?? Number(b.total_amount);
    return sum + Math.max(pend, 0);
  }, 0);

  const payments = paymentsRes.data ?? [];
  const collectionSummary = computePaymentCollectionSummary(payments);
  const grossCollections = collectionSummary.grossTotal;
  const totalRefunds = collectionSummary.totalRefunds;
  const totalReceived = collectionSummary.totalNet;

  // Advance received per booking (for Pending Payments Overview)
  const advByBooking = new Map<string, number>();
  payments.forEach((p) => {
    if (p.kind === "advance") {
      advByBooking.set(p.booking_id, (advByBooking.get(p.booking_id) ?? 0) + Number(p.amount));
    }
  });

  // Only bookings with an actual outstanding balance (> 0)
  const pendingBookings = activeBookings
    .map((b) => {
      const bal = balMap.get(b.id);
      const remaining = Math.max(bal?.pending ?? Number(b.total_amount), 0);
      return {
        id: b.id,
        booking_no: b.booking_no,
        customer_id: b.customer_id,
        customer_name: (b.customers as unknown as { full_name: string } | null)?.full_name ?? "—",
        total_amount: Number(b.total_amount),
        advance_received: advByBooking.get(b.id) ?? 0,
        remaining,
        due_date: b.start_at,
      };
    })
    .filter((b) => b.remaining > 0);

  const totalPendingAmount = pendingBookings.reduce((s, b) => s + b.remaining, 0);
  const pendingCustomerCount = new Set(pendingBookings.map((b) => b.customer_id)).size;

  const consolidatedPayments = buildConsolidatedPayments(
    activeBookings.map((b) => ({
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

  const totalCommission =
    (commissionsRes.data ?? []).reduce((s, c) => s + Number(c.expected_amount ?? 0), 0) +
    (vendorAgreementsRes.data ?? []).reduce((s, a) => s + Number(a.commission_amount ?? 0), 0);
  const totalCommissionPaid =
    (commPaymentsRes.data ?? []).reduce((s, p) => s + Number(p.amount), 0) +
    (vendorAgreementsRes.data ?? []).reduce((s, a) => s + Number(a.commission_received_amount ?? 0), 0);
  const totalCommissionPending = Math.max(totalCommission - totalCommissionPaid, 0);

  // Monthly Revenue Analysis (Jan–Dec real aggregates)
  const monthBuckets = new Map<string, { rev: number; count: number; out: number; comm: number }>();
  const ensureBucket = (m: string) => {
    if (!monthBuckets.has(m)) monthBuckets.set(m, { rev: 0, count: 0, out: 0, comm: 0 });
    return monthBuckets.get(m)!;
  };

  payments.forEach((p) => {
    ensureBucket(p.txn_date.slice(0, 7)).rev += p.kind === "refund" ? -Number(p.amount) : Number(p.amount);
  });
  confirmedBookings.forEach((b) => {
    const bucket = ensureBucket(b.start_at.slice(0, 7));
    bucket.count += 1;
    bucket.out += Math.max(balMap.get(b.id)?.pending ?? Number(b.total_amount), 0);
  });
  (commPaymentsRes.data ?? []).forEach((cp) => {
    ensureBucket(cp.received_on.slice(0, 7)).comm += Number(cp.amount);
  });

  const graphData: MonthlyMetricPoint[] = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([m, v]) => ({
      month: m,
      label: new Date(`${m}-01`).toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      revenueCollected: Math.max(v.rev, 0),
      bookingCount: v.count,
      outstandingBalance: v.out,
      commission: v.comm,
    }));

  const todayFormatted = now.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const glassCard =
    "rounded-xl border border-champagne/50 bg-white/90 shadow-sm backdrop-blur-sm transition-shadow hover:shadow-md";

  return (
    <div className="space-y-6">
      {/* 1. Welcome Banner */}
      <section className="relative overflow-hidden rounded-xl border border-champagne/50 bg-gradient-to-r from-[#302039] via-[#3d294a] to-[#50365F] px-6 py-6 text-white shadow-sm">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              "radial-gradient(circle at 85% 30%, #D6B875 0%, transparent 45%), linear-gradient(120deg, rgba(255,255,255,0.08) 1px, transparent 1px)",
            backgroundSize: "100% 100%, 32px 32px",
          }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-champagne">{todayFormatted}</p>
            <h1 className="mt-1 font-heading text-2xl font-semibold !text-white md:text-3xl">
              Welcome back, {me.full_name || "Admin"}
            </h1>
            <p className="mt-1 text-sm text-white/75">
              Live financial overview, confirmed schedule, and payment collections for S.M.S Party Hall.
            </p>
          </div>
          <Link
            href="/admin/reports"
            className="inline-flex items-center gap-2 rounded-lg bg-[#D6B875] px-4 py-2.5 text-sm font-semibold text-[#302039] shadow-xs transition-colors hover:bg-[#e3c685]"
          >
            <BarChart3 className="h-4 w-4" />View Full Reports
          </Link>
        </div>
      </section>

      {/* Dashboard Search & Calendar Date Filter */}
      <form className={`${glassCard} flex flex-wrap items-end gap-3 p-4`}>
        <div className="relative min-w-[220px] flex-1">
          <label className="mb-1 block text-[11px] font-medium text-muted">Search Customer or Booking</label>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <input
              name="q"
              defaultValue={sp.q ?? ""}
              placeholder="Search name, event, or #booking..."
              className={`${inputCls} pl-9`}
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">From Date</label>
          <input type="date" name="from" defaultValue={from} className={`${inputCls} w-auto`} />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">To Date</label>
          <input type="date" name="to" defaultValue={to} className={`${inputCls} w-auto`} />
        </div>
        <button type="submit" className={btn.royal}>Filter</button>
        {(q || from || to) && (
          <Link href="/admin" className={btn.secondary}>Reset</Link>
        )}
      </form>

      {/* 2. Four KPI Summary Cards (Standardised Global Metric Component) */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="Total Enquiries"
          value={totalEnquiries}
          hint={`${monthlyEnquiries} received this month`}
          icon={
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#E9E2ED]/80 text-[#302039]">
              <MessageSquarePlus className="h-4 w-4" />
            </span>
          }
        />
        <Metric
          label="Confirmed Bookings"
          value={totalConfirmedBookings}
          hint={
            cancelledBookingsCount > 0
              ? `${monthlyConfirmedBookings} this month · ${cancelledBookingsCount} cancelled`
              : `${monthlyConfirmedBookings} scheduled this month`
          }
          icon={
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#E9E2ED]/80 text-[#302039]">
              <CalendarCheck2 className="h-4 w-4" />
            </span>
          }
        />
        <Metric
          label="Customer Outstanding"
          value={inr(totalOutstanding)}
          hint="Active bookings minus net paid"
          icon={
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#D6B875]/25 text-[#7a5d1c]">
              <Wallet className="h-4 w-4" />
            </span>
          }
        />
        <Metric
          label="Total Amount Received"
          value={inr(totalReceived)}
          hint={
            totalRefunds > 0
              ? `Gross ${inr(grossCollections)} − Refunds ${inr(totalRefunds)}`
              : "Net of recorded transactions"
          }
          tone="emerald"
          icon={
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-100 text-emerald-800">
              <IndianRupee className="h-4 w-4" />
            </span>
          }
        />
      </section>

      {/* 2B. Bank vs Cash Collection Overview */}
      <section className={`${glassCard} p-5`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-semibold text-plum">Bank vs Cash Collection Overview</h2>
            <p className="text-xs text-muted">
              Centralised net collections across Bank / Digital (UPI, Bank Transfer, Card) and Cash.
            </p>
          </div>
          <Link
            href="/admin/reports/collections"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#302039] hover:underline"
          >
            Payment Collection Report <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <div className="grid grid-cols-2 gap-3 lg:col-span-3">
            <Metric
              label="Total Bank Collection"
              value={inr(collectionSummary.netBank)}
              hint={`Gross ${inr(collectionSummary.grossBank)} · Refunds ${inr(collectionSummary.bankRefunds)}`}
              icon={
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#E9E2ED]/80 text-[#302039]">
                  <Landmark className="h-4 w-4" />
                </span>
              }
            />
            <Metric
              label="Total Cash Collection"
              value={inr(collectionSummary.netCash)}
              hint={`Gross ${inr(collectionSummary.grossCash)} · Refunds ${inr(collectionSummary.cashRefunds)}`}
              icon={
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-100 text-emerald-800">
                  <Wallet className="h-4 w-4" />
                </span>
              }
            />
            <Metric
              label="Total Refunds"
              value={inr(collectionSummary.totalRefunds)}
              hint="Processed bank & cash refunds"
            />
            <Metric
              label="Net Collections"
              value={inr(collectionSummary.totalNet)}
              hint="Net Bank + Net Cash"
            />
          </div>
          <div className="rounded-xl border border-champagne/40 bg-ivory/50 p-4 lg:col-span-2">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Bank vs Cash Comparison</p>
            <BarChart
              data={[
                { label: "Net Bank (UPI / Transfer / Card)", value: Math.max(collectionSummary.netBank, 0) },
                { label: "Net Cash (Cash)", value: Math.max(collectionSummary.netCash, 0) },
                { label: "Total Refunds", value: collectionSummary.totalRefunds },
              ]}
            />
          </div>
        </div>
      </section>

      {/* 3. Vendor Commission Overview */}
      <section className={glassCard}>
        <header className="flex items-center justify-between border-b border-champagne/40 px-5 py-3.5">
          <h2 className="font-heading text-base font-semibold text-plum">Vendor Commission Overview</h2>
          <Link href="/admin/vendors" className="inline-flex items-center gap-1.5 text-xs font-medium text-royal hover:underline">
            <Store className="h-3.5 w-3.5" />Manage Vendors
          </Link>
        </header>
        <div className="grid divide-y divide-champagne/40 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="flex flex-col p-5">
            <p className="h-5 text-xs font-medium uppercase tracking-wide text-muted">Total Commission</p>
            <p className="money mt-2 text-2xl font-bold leading-none tabular-nums text-plum">{inr(totalCommission)}</p>
          </div>
          <div className="flex flex-col p-5">
            <p className="h-5 text-xs font-medium uppercase tracking-wide text-muted">Commission Paid</p>
            <p className="money mt-2 text-2xl font-bold leading-none tabular-nums text-emerald-800">{inr(totalCommissionPaid)}</p>
          </div>
          <div className="flex flex-col p-5">
            <p className="h-5 text-xs font-medium uppercase tracking-wide text-muted">Commission Pending</p>
            <p className="money mt-2 text-2xl font-bold leading-none tabular-nums text-[#302039]">{inr(totalCommissionPending)}</p>
          </div>
        </div>
      </section>

      {/* 4. Two-Column Split: Monthly Revenue Analysis (Left) + Upcoming Events (Right) */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className={`${glassCard} lg:col-span-2`}>
          <header className="flex items-center justify-between border-b border-champagne/40 px-5 py-3.5">
            <h2 className="font-heading text-base font-semibold text-plum">Monthly Revenue Analysis</h2>
            <span className="text-xs text-muted">Jan – Dec Time Series</span>
          </header>
          <div className="p-5">
            <MonthlyRevenueChart data={graphData} />
          </div>
        </div>

        <div className={glassCard}>
          <header className="flex items-center justify-between border-b border-champagne/40 px-5 py-3.5">
            <h2 className="font-heading text-base font-semibold text-plum">Upcoming Events</h2>
            <Link href="/admin/calendar" className="inline-flex items-center gap-1 text-xs font-medium text-royal hover:underline">
              <CalendarDays className="h-3.5 w-3.5" />View All
            </Link>
          </header>
          <div className="p-4">
            {upcomingRes.data?.filter((b) => {
              const name = (b.customers as unknown as { full_name: string } | null)?.full_name ?? "";
              const d = b.start_at.slice(0, 10);
              if (q && !name.toLowerCase().includes(q) && !b.event_category.toLowerCase().includes(q) && !String(b.booking_no).includes(q.replace(/^#/, ""))) return false;
              if (from && d < from) return false;
              if (to && d > to) return false;
              return true;
            }).length ? (
              <ul className="divide-y divide-champagne/30">
                {upcomingRes.data
                  .filter((b) => {
                    const name = (b.customers as unknown as { full_name: string } | null)?.full_name ?? "";
                    const d = b.start_at.slice(0, 10);
                    if (q && !name.toLowerCase().includes(q) && !b.event_category.toLowerCase().includes(q) && !String(b.booking_no).includes(q.replace(/^#/, ""))) return false;
                    if (from && d < from) return false;
                    if (to && d > to) return false;
                    return true;
                  })
                  .map((b) => {
                  const c = b.customers as unknown as { full_name: string } | null;
                  const h = b.halls as unknown as { name: string } | null;
                  return (
                    <li key={b.id} className="py-3 first:pt-1 last:pb-1">
                      <Link href={`/admin/bookings/${b.id}`} className="block rounded-lg p-1.5 transition-colors hover:bg-ivory/80">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-plum">{c?.full_name}</p>
                          <span className="shrink-0 rounded-full bg-[#E9E2ED] px-2 py-0.5 text-[10px] font-medium capitalize text-[#302039]">
                            {b.status}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted">{b.event_category} · {h?.name}</p>
                        <p className="mt-0.5 text-[11px] font-medium text-[#50365F]">
                          {fmtDate(b.start_at)} ·{" "}
                          {new Date(b.start_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} –{" "}
                          {new Date(b.end_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState title="No upcoming events" hint="Confirmed future bookings will appear here." />
            )}
          </div>
        </div>
      </section>

      {/* 5. Dedicated Pending Payments Overview */}
      <section className={`${glassCard} overflow-hidden`}>
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-champagne/40 px-6 py-4">
          <div>
            <h2 className="font-heading text-lg font-semibold text-plum">Pending Payments Overview</h2>
            <p className="text-xs text-muted">
              Total Pending: <b className="money text-plum">{inr(totalPendingAmount)}</b> ·{" "}
              <b>{pendingCustomerCount}</b> customer{pendingCustomerCount === 1 ? "" : "s"} with outstanding balances
            </p>
          </div>
          <Link
            href="/admin/payments"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D6B875] px-4 py-2 text-xs font-semibold text-[#302039] transition-colors hover:bg-[#e3c685]"
          >
            View All Pending Payments <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </header>

        {pendingBookings.length ? (
          <div className="overflow-x-auto">
            <table className={`${tableCls.table} min-w-[740px]`}>
              <thead className="bg-[#50365F] text-xs uppercase tracking-wider text-white">
                <tr>
                  <th className={tableCls.th}>Customer Name</th>
                  <th className={tableCls.th}>Booking ID</th>
                  <th className={`${tableCls.th} text-right`}>Total Booking</th>
                  <th className={`${tableCls.th} text-right`}>Advance Received</th>
                  <th className={`${tableCls.th} text-right`}>Remaining Amount</th>
                  <th className={tableCls.th}>Payment Due Date</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {pendingBookings.slice(0, 6).map((b) => (
                  <tr key={b.id} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-plum`}>{b.customer_name}</td>
                    <td className={tableCls.td}>
                      <Link href={`/admin/bookings/${b.id}`} className="font-semibold text-[#50365F] hover:underline">
                        #{b.booking_no}
                      </Link>
                    </td>
                    <td className={`${tableCls.td} money text-right`}>{inr(b.total_amount)}</td>
                    <td className={`${tableCls.td} money text-right text-muted`}>{inr(b.advance_received)}</td>
                    <td className={`${tableCls.td} money text-right font-bold`} style={{ color: "#DC2626" }}>{inr(b.remaining)}</td>
                    <td className={`${tableCls.td} text-muted`}>{fmtDate(b.due_date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6">
            <EmptyState title="All bookings are fully paid" hint="No customers currently have an outstanding balance." />
          </div>
        )}
      </section>

      {/* 6. Full-Width Consolidated Recent Payment History Table */}
      <section className={`${glassCard} overflow-hidden`}>
        <header className="flex items-center justify-between border-b border-champagne/40 px-6 py-4">
          <div>
            <h2 className="font-heading text-lg font-semibold text-plum">Recent Payment History</h2>
            <p className="text-xs text-muted">One consolidated row per booking · Click any row for full payment breakdown</p>
          </div>
          <Link
            href="/admin/payments"
            className="inline-flex items-center gap-1.5 rounded-lg border border-champagne/70 bg-ivory px-3.5 py-2 text-xs font-semibold text-plum transition-colors hover:bg-champagne/30"
          >
            View All Payments <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </header>

        <ConsolidatedPaymentsTable rows={consolidatedPayments.slice(0, 10)} />
      </section>
    </div>
  );
}
