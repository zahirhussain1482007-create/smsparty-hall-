"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FileSpreadsheet, Search, X } from "lucide-react";
import { Card, EmptyState, StatusBadge, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { ENQUIRY_STATUSES, EVENT_TYPES, PAYMENT_MODES, STATUS_LABEL, paymentModeLabel, type EnquiryStatus } from "@/lib/constants";

export type OrderRow = {
  id: string;
  customer_name: string;
  customer_phone: string;
  event_type: string;
  event_date: string | null;
  created_at: string;
  status: string;
  booking_id: string | null;
  booking_no: number | null;
  booking_status: string | null;
  advance: number;
  paid: number;
  refund: number;
  approved_refund: number;
  refund_status: string | null;
  payment_modes: string[];
};

function escHtml(v: string | number) {
  return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const PAGE_SIZE = 25;

export function OrderManagementClient({ rows }: { rows: OrderRow[] }) {
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [eventFilter, setEventFilter] = useState("");
  const [modeFilter, setModeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (q) {
        const cleanQ = q.replace(/^#/, "");
        const match =
          r.customer_name.toLowerCase().includes(q) ||
          r.customer_phone.toLowerCase().includes(q) ||
          r.event_type.toLowerCase().includes(q) ||
          (r.booking_no != null && String(r.booking_no).includes(cleanQ));
        if (!match) return false;
      }
      const d = (r.event_date || r.created_at).slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      if (eventFilter && r.event_type !== eventFilter) return false;
      if (modeFilter && !r.payment_modes.includes(modeFilter)) return false;
      if (statusFilter) {
        if (statusFilter === "refund") {
          if (r.refund <= 0) return false;
        } else if (statusFilter === "cancelled") {
          if (r.booking_status !== "cancelled" && r.status !== "cancelled") return false;
        } else {
          if (r.status !== statusFilter || r.booking_status === "cancelled") return false;
        }
      }
      return true;
    });
  }, [rows, search, dateFrom, dateTo, eventFilter, modeFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function exportExcel() {
    const headers = [
      "Customer",
      "Contact",
      "Booking ID",
      "Event",
      "Event Date",
      "Advance (INR)",
      "Paid (INR)",
      "Refund (INR)",
      "Payment Methods",
      "Date of Enquiry",
      "Status",
    ];
    const bodyRows = filtered.map((r) => {
      const displayStatus =
        r.refund > 0
          ? "Refund"
          : r.booking_status === "cancelled"
            ? "Cancelled"
            : STATUS_LABEL[r.status as EnquiryStatus] ?? r.status;
      return [
        r.customer_name,
        r.customer_phone,
        r.booking_no != null ? `#${r.booking_no}` : "—",
        r.event_type,
        r.event_date ? fmtDate(r.event_date) : "—",
        r.advance,
        Math.max(r.paid, 0),
        r.refund,
        r.payment_modes.map((m) => paymentModeLabel(m)).join(", ") || "—",
        fmtDate(r.created_at),
        displayStatus,
      ];
    });

    const html = `<html><head><meta charset="utf-8" /></head><body>
      <h3>S.M.S Party Hall — Order Management (${filtered.length} Orders)</h3>
      <table border="1" cellspacing="0" cellpadding="4">
        <thead><tr>${headers
          .map((h) => `<th style="background:#302039;color:#FFFFFF;font-weight:bold;">${escHtml(h)}</th>`)
          .join("")}</tr></thead>
        <tbody>${bodyRows
          .map((row) => `<tr>${row.map((c) => `<td>${escHtml(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody>
      </table>
    </body></html>`;

    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sms-order-management-${new Date().toISOString().slice(0, 10)}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const hasFilters = Boolean(search || dateFrom || dateTo || eventFilter || modeFilter || statusFilter);

  return (
    <div className="space-y-4">
      {/* Instant Payment-Window-Style Search, Calendar & Filter Bar + Excel Download */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted">
            Showing <b className="text-plum">{filtered.length}</b> of <b className="text-plum">{rows.length}</b> orders
          </p>
          <button type="button" onClick={exportExcel} className={btn.primary}>
            <FileSpreadsheet className="h-4 w-4" />
            Download Excel
          </button>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-muted" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search customer, phone, or #booking…"
              className={`${inputCls} py-2.5 pl-10 text-sm`}
            />
          </div>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            aria-label="From Date"
            className={inputCls}
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            aria-label="To Date"
            className={inputCls}
          />
          <select
            value={eventFilter}
            onChange={(e) => {
              setEventFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Event Type"
            className={inputCls}
          >
            <option value="">All Events</option>
            {EVENT_TYPES.map((ev) => (
              <option key={ev} value={ev}>
                {ev}
              </option>
            ))}
          </select>
          <select
            value={modeFilter}
            onChange={(e) => {
              setModeFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Payment Method"
            className={inputCls}
          >
            <option value="">All Methods</option>
            {PAYMENT_MODES.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <div className="flex gap-1.5">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Status"
              className={inputCls}
            >
              <option value="">All Status</option>
              {ENQUIRY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
              <option value="refund">Refund</option>
            </select>
            {hasFilters && (
              <button
                type="button"
                title="Clear filters"
                onClick={() => {
                  setSearch("");
                  setDateFrom("");
                  setDateTo("");
                  setEventFilter("");
                  setModeFilter("");
                  setStatusFilter("");
                  setPage(1);
                }}
                className={btn.secondary}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Orders Table */}
      <Card className="overflow-hidden !p-0">
        {!paged.length ? (
          <div className="p-6">
            <EmptyState
              title={hasFilters ? "No orders match your filters" : "No orders yet"}
              hint={hasFilters ? "Try clearing your search or date filters." : "Website submissions and manually added orders will appear here."}
              action={hasFilters ? undefined : { href: "/admin/enquiries/new", label: "Add New Order" }}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className={`${tableCls.table} min-w-[900px]`}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Customer</th>
                  <th className={tableCls.th}>Contact</th>
                  <th className={tableCls.th}>Event</th>
                  <th className={`${tableCls.th} text-right`}>Advance</th>
                  <th className={`${tableCls.th} text-right`}>Paid</th>
                  <th className={`${tableCls.th} text-right`}>Refund</th>
                  <th className={tableCls.th}>Date of Enquiry</th>
                  <th className={tableCls.th}>Status</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {paged.map((r) => (
                  <tr key={r.id} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium`}>
                      <Link href={`/admin/enquiries/${r.id}`} className="text-royal hover:underline">
                        {r.customer_name}
                      </Link>
                      {r.booking_id && (
                        <Link
                          href={`/admin/bookings/${r.booking_id}`}
                          className="ml-2 text-xs font-semibold text-muted hover:underline"
                        >
                          (#{r.booking_no})
                        </Link>
                      )}
                      {r.payment_modes.length > 0 && (
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {r.payment_modes.map((m) => (
                            <span key={m} className="rounded bg-plum/10 px-1.5 py-0.5 text-[10px] font-medium text-plum">
                              {paymentModeLabel(m)}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className={tableCls.td}>{r.customer_phone}</td>
                    <td className={tableCls.td}>
                      <div className="font-medium text-plum">{r.event_type}</div>
                      {r.event_date && <div className="text-xs text-muted">{fmtDate(r.event_date)}</div>}
                    </td>
                    <td className={`${tableCls.td} money text-right font-semibold text-plum`}>{inr(r.advance)}</td>
                    <td className={`${tableCls.td} money text-right font-semibold text-emerald-700`}>
                      {inr(Math.max(r.paid, 0))}
                    </td>
                    <td className={`${tableCls.td} money text-right font-semibold ${r.refund > 0 ? "text-red-600" : "text-muted"}`}>
                      <div>{inr(r.refund)}</div>
                      {r.booking_status === "cancelled" && (
                        <div
                          className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            r.refund_status === "refund_completed" || r.refund > 0
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {r.refund_status === "refund_completed" || r.refund > 0
                            ? "Refund Completed"
                            : r.approved_refund > 0
                              ? `Approved: ${inr(r.approved_refund)}`
                              : "No Refund"}
                        </div>
                      )}
                    </td>
                    <td className={tableCls.td}>{fmtDate(r.created_at)}</td>
                    <td className={tableCls.td}>
                      {r.refund > 0 ? (
                        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                          Refund
                        </span>
                      ) : r.booking_status === "cancelled" ? (
                        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                          Cancelled
                        </span>
                      ) : (
                        <StatusBadge status={r.status as EnquiryStatus} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-champagne/40 px-4 py-3 text-xs text-muted">
            <span>
              Page <b className="text-plum">{safePage}</b> of <b className="text-plum">{totalPages}</b>
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={`${btn.secondary} disabled:opacity-40`}
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className={`${btn.secondary} disabled:opacity-40`}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
