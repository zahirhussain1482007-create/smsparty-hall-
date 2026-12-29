"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Download, Printer, Search, X } from "lucide-react";
import { EmptyState, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import type { ConsolidatedPaymentRow } from "@/lib/payments";

export function ConsolidatedPaymentsTable({
  rows,
  showControls = false,
}: {
  rows: ConsolidatedPaymentRow[];
  showControls?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState<ConsolidatedPaymentRow | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (q) {
        const matchName = r.customer_name.toLowerCase().includes(q);
        const matchBooking = String(r.booking_no).includes(q) || `#${r.booking_no}`.includes(q);
        const matchTxn = r.txn_id.toLowerCase().includes(q);
        if (!matchName && !matchBooking && !matchTxn) return false;
      }
      if (statusFilter && r.status !== statusFilter) return false;
      return true;
    });
  }, [rows, query, statusFilter]);

  function exportCsv() {
    const header = ["Transaction ID", "Customer", "Booking ID", "Total Booking", "Total Paid", "Balance", "Status"];
    const csvRows = [
      header,
      ...filtered.map((r) => [
        r.txn_id,
        r.customer_name,
        `#${r.booking_no}`,
        String(r.total_booking_amount),
        String(r.total_paid),
        String(r.balance),
        r.status,
      ]),
    ];
    const csv = csvRows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sms-consolidated-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function statusBadge(status: ConsolidatedPaymentRow["status"]) {
    if (status === "Fully Paid") {
      return "inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-[#16834A]";
    }
    if (status === "Pending") {
      return "inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800";
    }
    return "inline-block rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700";
  }

  return (
    <div className="space-y-4">
      {showControls && (
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search customer, booking #, or TXN ID…"
              className={`${inputCls} pl-9`}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by payment status"
            className={`${inputCls} w-auto`}
          >
            <option value="">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Fully Paid">Fully Paid</option>
            <option value="Overpaid (Admin Review)">Overpaid (Admin Review)</option>
          </select>
          <button type="button" onClick={exportCsv} className={btn.secondary}>
            <Download className="h-4 w-4" />Export Excel / CSV
          </button>
          <button type="button" onClick={() => window.print()} className={btn.primary}>
            <Printer className="h-4 w-4" />Print / PDF
          </button>
        </div>
      )}

      {!filtered.length ? (
        <EmptyState title="No payment records found" hint="Recorded customer payments will appear here, consolidated per booking." />
      ) : (
        <div className="max-h-[460px] overflow-x-auto overflow-y-auto">
          <table className={`${tableCls.table} min-w-[880px]`}>
            <thead className="sticky top-0 z-10 bg-[#302039] text-xs uppercase tracking-wider text-white">
              <tr>
                <th className={tableCls.th}>Transaction ID</th>
                <th className={tableCls.th}>Customer</th>
                <th className={tableCls.th}>Booking ID</th>
                <th className={tableCls.th}>Payment Dates</th>
                <th className={`${tableCls.th} text-right`}>Total Paid</th>
                <th className={`${tableCls.th} text-right`}>Balance</th>
                <th className={`${tableCls.th} text-center`}>Status</th>
              </tr>
            </thead>
            <tbody className={tableCls.tbody}>
              {filtered.map((r) => (
                <tr
                  key={r.booking_id}
                  onClick={() => setSelected(r)}
                  className={`${tableCls.tr} cursor-pointer`}
                  title="Click to view full payment breakdown"
                >
                  <td className={`${tableCls.td} font-semibold text-plum`}>
                    <span className="underline decoration-champagne underline-offset-2">{r.txn_id}</span>
                  </td>
                  <td className={`${tableCls.td} font-medium text-plum`}>{r.customer_name}</td>
                  <td className={tableCls.td}>
                    <Link
                      href={`/admin/bookings/${r.booking_id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-semibold text-[#50365F] hover:underline"
                    >
                      #{r.booking_no}
                    </Link>
                    <div className="text-[11px] text-muted">Booked: {fmtDate(r.booking_date)}</div>
                  </td>
                  <td className={`${tableCls.td} text-xs`}>
                    {r.advance_date && (
                      <div>
                        <span className="text-muted">Adv:</span> <b className="text-plum">{fmtDate(r.advance_date)}</b>
                      </div>
                    )}
                    {r.part_payment_dates.length > 0 && (
                      <div>
                        <span className="text-muted">Part:</span>{" "}
                        <span className="text-plum">{r.part_payment_dates.map((d) => fmtDate(d)).join(", ")}</span>
                      </div>
                    )}
                    {r.full_payment_date && (
                      <div>
                        <span className="text-emerald-700 font-medium">Full:</span>{" "}
                        <b className="text-emerald-800">{fmtDate(r.full_payment_date)}</b>
                      </div>
                    )}
                  </td>
                  <td className={`${tableCls.td} money text-right text-base font-bold text-plum`}>
                    {inr(r.total_paid)}
                  </td>
                  <td
                    className={`money ${tableCls.td} text-right text-base font-bold`}
                    style={{ color: r.balance > 0 ? "#DC2626" : "#16834A" }}
                  >
                    {inr(r.balance)}
                  </td>
                  <td className={`${tableCls.td} text-center`}>
                    <span className={statusBadge(r.status)}>{r.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Payment Breakdown Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-plum/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-champagne bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-champagne/40 pb-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted">
                  {selected.txn_id} · Booking #{selected.booking_no}
                </p>
                <h3 className="font-heading text-xl font-semibold text-plum">{selected.customer_name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close breakdown"
                className="rounded-md p-1 text-muted hover:bg-ivory"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 rounded-lg border border-champagne/50 bg-ivory p-3.5 text-sm">
              <div>
                <p className="text-[11px] uppercase text-muted">Booking Amount</p>
                <p className="money mt-0.5 text-base font-semibold text-plum">{inr(selected.total_booking_amount)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-muted">Total Received</p>
                <p className="money mt-0.5 text-base font-semibold text-plum">{inr(selected.total_paid)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-muted">Balance</p>
                <p
                  className="money mt-0.5 text-base font-bold"
                  style={{ color: selected.balance > 0 ? "#DC2626" : "#16834A" }}
                >
                  {inr(selected.balance)}
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-champagne/40 bg-white p-3 text-xs sm:grid-cols-4">
              <div>
                <span className="text-muted">Booking Date:</span>
                <p className="font-semibold text-plum">{fmtDate(selected.booking_date)}</p>
              </div>
              <div>
                <span className="text-muted">Advance Date:</span>
                <p className="font-semibold text-plum">{selected.advance_date ? fmtDate(selected.advance_date) : "—"}</p>
              </div>
              <div>
                <span className="text-muted">Part Payment Dates:</span>
                <p className="font-semibold text-plum">
                  {selected.part_payment_dates.length ? selected.part_payment_dates.map((d) => fmtDate(d)).join(", ") : "—"}
                </p>
              </div>
              <div>
                <span className="text-muted">Full Payment Date:</span>
                <p className="font-semibold text-emerald-700">
                  {selected.full_payment_date ? fmtDate(selected.full_payment_date) : "Pending"}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                Individual Payment Breakdown ({selected.items.length} transaction{selected.items.length === 1 ? "" : "s"})
              </p>
              <ul className="max-h-60 divide-y divide-champagne/40 overflow-y-auto rounded-lg border border-champagne/50">
                {selected.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <div>
                      <p className="font-medium capitalize text-plum">
                        {item.kind} Payment{" "}
                        <span className="text-xs font-normal text-muted">(#TXN-{item.txn_no})</span>
                      </p>
                      <p className="text-xs text-muted">
                        {fmtDate(item.txn_date)} · <span className="uppercase">{item.mode.replace("_", " ")}</span>
                        {item.reference ? ` · Ref: ${item.reference}` : ""} · By {item.recorded_by}
                      </p>
                    </div>
                    <span className="money font-bold text-plum">
                      {item.kind === "refund" ? "−" : ""}{inr(item.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-5 flex items-center justify-between">
              <span className={statusBadge(selected.status)}>{selected.status}</span>
              <div className="flex gap-2">
                {selected.balance > 0 && (
                  <Link href={`/admin/payments?booking=${selected.booking_id}`} className={btn.primary}>
                    Record Payment
                  </Link>
                )}
                <button type="button" onClick={() => setSelected(null)} className={btn.secondary}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
