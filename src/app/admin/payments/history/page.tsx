import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { PAYMENT_MODES } from "@/lib/constants";

const PAGE_SIZE = 25;

export default async function AdminPaymentHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    from?: string;
    to?: string;
    mode?: string;
    status?: string;
    page?: string;
  }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const from = (sp.from ?? "").trim();
  const to = (sp.to ?? "").trim();
  const mode = (sp.mode ?? "").trim();
  const status = (sp.status ?? "").trim();
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();

  // Fetch all payments including refund transactions and cancelled bookings for complete financial audit history
  let query = supabase
    .from("payments")
    .select(
      "id, txn_no, booking_id, kind, amount, mode, txn_date, reference, notes, bookings!inner(id, booking_no, status, customers!inner(full_name, phone)), receipts(id, receipt_no)",
    )
    .order("txn_date", { ascending: false })
    .order("txn_no", { ascending: false });

  if (from) query = query.gte("txn_date", from);
  if (to) query = query.lte("txn_date", to);
  if (mode) query = query.eq("mode", mode);
  if (status === "refunded") query = query.eq("kind", "refund");
  else if (status === "completed") query = query.neq("kind", "refund");

  const { data: rawRows, error } = await query;

  type RawPaymentRow = {
    id: string;
    txn_no: number;
    booking_id: string;
    kind: string;
    amount: number;
    mode: string;
    txn_date: string;
    reference: string | null;
    notes: string | null;
    bookings: {
      id: string;
      booking_no: number;
      status: string;
      customers: { full_name: string; phone: string };
    };
    receipts: { id: string; receipt_no: string }[] | null;
  };

  const rows = ((rawRows ?? []) as unknown as RawPaymentRow[]).filter((r) => {
    if (!q) return true;
    const term = q.toLowerCase();
    const orderIdStr = `#${r.bookings.booking_no}`;
    const txnIdStr = `txn-${r.txn_no}`;
    return (
      r.bookings.customers.full_name.toLowerCase().includes(term) ||
      r.bookings.customers.phone.toLowerCase().includes(term) ||
      String(r.bookings.booking_no).includes(term) ||
      orderIdStr.includes(term) ||
      txnIdStr.includes(term) ||
      (r.reference ?? "").toLowerCase().includes(term)
    );
  });

  const totalCount = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (mode) params.set("mode", mode);
    if (status) params.set("status", status);
    params.set("page", String(p));
    return `/admin/payments/history?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment History"
        subtitle={`${totalCount} transaction${totalCount === 1 ? "" : "s"} recorded (includes advances, instalments, final payments, and refunds)`}
        action={
          <Link href="/admin/payments" className={btn.secondary}>
            <ArrowLeft className="h-4 w-4" />
            Back to Payments
          </Link>
        }
      />

      {/* Search & Filters */}
      <Card className="p-4">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <input
              name="q"
              defaultValue={q}
              placeholder="Search Order ID (#1), TXN ID, or Customer"
              className={`${inputCls} pl-9`}
            />
          </div>
          <div>
            <input
              type="date"
              name="from"
              defaultValue={from}
              aria-label="From Date"
              className={inputCls}
            />
          </div>
          <div>
            <input
              type="date"
              name="to"
              defaultValue={to}
              aria-label="To Date"
              className={inputCls}
            />
          </div>
          <div>
            <select name="mode" defaultValue={mode} aria-label="Payment Method" className={inputCls}>
              <option value="">All Methods</option>
              {PAYMENT_MODES.map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <select name="status" defaultValue={status} aria-label="Transaction Status" className={inputCls}>
              <option value="">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="refunded">Refunded</option>
            </select>
            <button type="submit" className={btn.royal}>
              Filter
            </button>
          </div>
        </form>
      </Card>

      {/* Transaction History Table */}
      <Card className="overflow-hidden !p-0">
        {error ? (
          <p className="p-6 text-sm text-danger">Could not load payment history: {error.message}</p>
        ) : !pagedRows.length ? (
          <div className="p-6">
            <EmptyState
              title={q || from || to || mode || status ? "No matching transactions" : "No payment transactions yet"}
              hint={
                q || from || to || mode || status
                  ? "Try adjusting or clearing your search and date filters."
                  : "Payments and refunds recorded in the Payment Window will appear here."
              }
              action={{ href: "/admin/payments", label: "Go to Payments" }}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className={`${tableCls.table} min-w-[920px]`}>
                <thead className="bg-[#302039] text-xs uppercase tracking-wider text-white">
                  <tr>
                    <th className={tableCls.th}>Transaction ID</th>
                    <th className={tableCls.th}>Order ID</th>
                    <th className={tableCls.th}>Customer Name</th>
                    <th className={tableCls.th}>Payment Date</th>
                    <th className={tableCls.th}>Payment Method</th>
                    <th className={`${tableCls.th} text-right`}>Transaction Amount</th>
                    <th className={tableCls.th}>Transaction Type</th>
                    <th className={`${tableCls.th} text-center`}>Payment Status</th>
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  {pagedRows.map((p) => {
                    const isRefund = p.kind === "refund";
                    const rec = p.receipts?.[0];
                    return (
                      <tr key={p.id} className={tableCls.tr}>
                        <td className={`${tableCls.td} font-semibold text-plum`}>
                          <div>TXN-{p.txn_no}</div>
                          {rec && (
                            <Link
                              href={`/admin/receipts/${rec.id}`}
                              className="text-[11px] font-medium text-royal hover:underline"
                            >
                              {rec.receipt_no}
                            </Link>
                          )}
                        </td>
                        <td className={tableCls.td}>
                          <Link
                            href={`/admin/bookings/${p.booking_id}`}
                            className="font-semibold text-[#50365F] hover:underline"
                          >
                            #{p.bookings.booking_no}
                          </Link>
                          {p.bookings.status === "cancelled" && (
                            <span className="ml-1.5 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                              Cancelled
                            </span>
                          )}
                        </td>
                        <td className={tableCls.td}>
                          <div className="font-medium text-plum">{p.bookings.customers.full_name}</div>
                          <div className="text-xs text-muted">{p.bookings.customers.phone}</div>
                        </td>
                        <td className={tableCls.td}>{fmtDate(p.txn_date)}</td>
                        <td className={`${tableCls.td} uppercase text-xs font-medium text-plum`}>
                          <div>{p.mode.replace("_", " ")}</div>
                          {p.reference && <div className="text-[11px] normal-case text-muted">Ref: {p.reference}</div>}
                        </td>
                        <td
                          className={`${tableCls.td} money text-right text-sm font-bold ${
                            isRefund ? "text-red-600" : "text-plum"
                          }`}
                        >
                          {isRefund ? "−" : ""}
                          {inr(Number(p.amount))}
                        </td>
                        <td className={tableCls.td}>
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                              isRefund
                                ? "bg-red-100 text-red-700"
                                : p.kind === "advance"
                                  ? "bg-plum/10 text-plum"
                                  : p.kind === "final"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-champagne/40 text-plum"
                            }`}
                          >
                            {p.kind}
                          </span>
                        </td>
                        <td className={`${tableCls.td} text-center`}>
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isRefund
                                ? "bg-red-100 text-red-700"
                                : "bg-emerald-100 text-[#16834A]"
                            }`}
                          >
                            {isRefund ? "Refunded" : "Completed"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-champagne/40 px-5 py-3 text-xs text-muted">
                <span>
                  Page <b className="text-plum">{safePage}</b> of <b className="text-plum">{totalPages}</b> ({totalCount} total)
                </span>
                <div className="flex items-center gap-2">
                  {safePage > 1 ? (
                    <Link href={pageHref(safePage - 1)} className={btn.secondary}>
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </Link>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-champagne/40 px-3 py-1.5 opacity-50">
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </span>
                  )}
                  {safePage < totalPages ? (
                    <Link href={pageHref(safePage + 1)} className={btn.secondary}>
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-champagne/40 px-3 py-1.5 opacity-50">
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
