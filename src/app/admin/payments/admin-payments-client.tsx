"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Receipt, Search, X } from "lucide-react";
import { EmptyState, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { paymentModeLabel } from "@/lib/constants";
import { recordAdminPaymentAction } from "./actions";
import { markBookingRefundCompletedAction } from "@/app/admin/bookings/actions";
import { recordStaffPaymentJsonAction } from "@/app/staff/payments/actions";

export type PaymentTxnItem = {
  id: string;
  txn_no: number;
  kind: string;
  amount: number;
  mode: string;
  txn_date: string;
  reference: string | null;
  recorded_by: string;
  receipt_id?: string | null;
  receipt_no?: string | null;
};

export type AdminBookingPaymentSummary = {
  booking_id: string;
  booking_no: number;
  txn_id: string;
  customer_name: string;
  customer_phone: string;
  hall_name: string;
  event_category: string;
  event_date: string;
  booking_date?: string;
  booking_status: string;
  total_amount: number;
  advance_received: number;
  subsequent_received: number;
  original_paid: number;
  refund_amount: number;
  approved_refund?: number;
  total_paid: number;
  balance: number | null;
  payment_status: "Pending" | "Fully Paid" | "Refund" | "Cancelled" | "Overpaid – Admin Review";
  items: PaymentTxnItem[];
};

const PAYMENT_MODES_OPTIONS = [
  ["upi", "UPI"],
  ["bank_transfer", "Bank Transfer"],
  ["card", "Card"],
  ["cash", "Cash"],
  ["cheque", "Cheque"],
] as const;

export function AdminPaymentsClient({
  bookings,
  initialBookingId,
  portalMode = "admin",
}: {
  bookings: AdminBookingPaymentSummary[];
  initialBookingId?: string;
  portalMode?: "admin" | "staff";
}) {
  const isStaff = portalMode === "staff";
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modeFilter, setModeFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string>(initialBookingId ?? "");

  // Payment form state
  const [kind, setKind] = useState<"advance" | "subsequent" | "final">("subsequent");
  const [mode, setMode] = useState("upi");
  const [amount, setAmount] = useState("");
  const [txnDate, setTxnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [authorizeOverpay, setAuthorizeOverpay] = useState(false);
  const [authorizeCancelled, setAuthorizeCancelled] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{ receiptId?: string; receiptNo?: string; amount: number } | null>(null);
  const [pending, start] = useTransition();

  const searchMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    const hasFilter = Boolean(q || dateFrom || dateTo || statusFilter || modeFilter);
    const list = bookings.filter((b) => {
      if (q) {
        const match =
          b.customer_name.toLowerCase().includes(q) ||
          b.customer_phone.toLowerCase().includes(q) ||
          b.txn_id.toLowerCase().includes(q) ||
          String(b.booking_no).includes(q) ||
          `#${b.booking_no}`.includes(q);
        if (!match) return false;
      }
      const evDate = b.event_date.slice(0, 10);
      if (dateFrom && evDate < dateFrom) return false;
      if (dateTo && evDate > dateTo) return false;
      if (statusFilter && b.payment_status !== statusFilter) return false;
      if (modeFilter && !b.items.some((i) => i.mode === modeFilter)) return false;
      return true;
    });
    return hasFilter ? list : list.slice(0, 8);
  }, [bookings, search, dateFrom, dateTo, statusFilter, modeFilter]);

  const selectedBooking = useMemo(
    () => bookings.find((b) => b.booking_id === selectedId) ?? null,
    [bookings, selectedId],
  );

  function selectBooking(b: AdminBookingPaymentSummary) {
    setSelectedId(b.booking_id);
    setFormErr(null);
    setSuccessInfo(null);
    setAuthorizeOverpay(false);
    setAuthorizeCancelled(false);
    const bal = b.balance ?? 0;
    setAmount(bal > 0 ? String(bal) : "");
    setKind(b.items.length === 0 ? "advance" : bal > 0 ? "final" : "subsequent");
  }

  function statusBadge(status: AdminBookingPaymentSummary["payment_status"]) {
    if (status === "Fully Paid") {
      return "inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-[#16834A]";
    }
    if (status === "Pending") {
      return "inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800";
    }
    if (status === "Cancelled") {
      return "inline-block rounded-full bg-plum/10 px-3 py-1 text-xs font-semibold text-plum";
    }
    return "inline-block rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700";
  }

  function handleRecord(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBooking) return;
    setFormErr(null);
    setSuccessInfo(null);

    const amt = Number(amount);
    if (Number.isNaN(amt) || amt <= 0) {
      setFormErr("Payment amount must be greater than zero.");
      return;
    }
    if (selectedBooking.booking_status === "cancelled" && !authorizeCancelled) {
      setFormErr("This booking is cancelled. Tick Admin authorization to record a payment.");
      return;
    }
    if (selectedBooking.balance !== null && amt > selectedBooking.balance && !authorizeOverpay) {
      setFormErr("Amount exceeds the remaining balance. Tick Admin authorization to record an overpayment.");
      return;
    }

    start(async () => {
      const res = isStaff
        ? await recordStaffPaymentJsonAction({
            booking_id: selectedBooking.booking_id,
            kind,
            amount: amt,
            mode,
            txn_date: txnDate,
            reference,
            notes,
          })
        : await recordAdminPaymentAction({
            booking_id: selectedBooking.booking_id,
            kind,
            amount: amt,
            mode,
            txn_date: txnDate,
            reference,
            notes,
            authorize_overpayment: authorizeOverpay,
          });
      if (!res.ok) {
        setFormErr(res.error ?? "Failed to record payment.");
      } else {
        setSuccessInfo({ receiptId: res.receiptId, receiptNo: res.receiptNo, amount: amt });
        setAmount("");
        setReference("");
        setNotes("");
        setAuthorizeOverpay(false);
        router.refresh();
      }
    });
  }

  const glassCard = "rounded-xl border border-champagne/50 bg-white/90 shadow-sm backdrop-blur-sm";

  return (
    <div className="space-y-6">
      {/* 2. Customer / Transaction ID Search Panel */}
      <section className={`${glassCard} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-semibold text-plum">Find Customer or Booking</h2>
            <p className="text-xs text-muted">
              Search by customer name, phone number, Transaction ID (e.g. TXN-1), or Booking ID (e.g. #1), then click a row to select.
            </p>
          </div>
          {selectedBooking && (
            <button
              type="button"
              onClick={() => { setSelectedId(""); setSuccessInfo(null); setFormErr(null); }}
              className={btn.secondary}
            >
              <X className="h-4 w-4" />Clear Selection
            </button>
          )}
        </div>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name, phone, TXN-1, or #1…"
              className={`${inputCls} py-2.5 pl-10 text-sm`}
            />
          </div>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Event Date From"
            className={inputCls}
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Event Date To"
            className={inputCls}
          />
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            aria-label="Filter by Payment Method"
            className={inputCls}
          >
            <option value="">All Methods</option>
            {PAYMENT_MODES_OPTIONS.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
          <div className="flex gap-1.5">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by Payment Status"
              className={inputCls}
            >
              <option value="">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Fully Paid">Fully Paid</option>
              <option value="Refund">Refund</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            {(search || dateFrom || dateTo || statusFilter || modeFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setDateFrom("");
                  setDateTo("");
                  setStatusFilter("");
                  setModeFilter("");
                }}
                className={btn.secondary}
                title="Reset filters"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg border border-champagne/50">
          {!searchMatches.length ? (
            <EmptyState title="No matching bookings" hint="Try searching by another name, phone, or booking number." />
          ) : (
            <table className={`${tableCls.table} min-w-[920px]`}>
              <thead className="bg-[#302039] text-xs uppercase tracking-wider text-white">
                <tr>
                  <th className={tableCls.th}>Transaction ID</th>
                  <th className={tableCls.th}>Customer</th>
                  <th className={tableCls.th}>Phone</th>
                  <th className={tableCls.th}>Booking ID</th>
                  <th className={tableCls.th}>Event Date</th>
                  <th className={`${tableCls.th} text-right`}>Agreed</th>
                  <th className={`${tableCls.th} text-right`}>Total Paid</th>
                  <th className={`${tableCls.th} text-right`}>Refund</th>
                  <th className={`${tableCls.th} text-right`}>Balance</th>
                  <th className={`${tableCls.th} text-center`}>Status</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {searchMatches.map((b) => {
                  const isSel = b.booking_id === selectedId;
                  const modes = Array.from(new Set(b.items.map((i) => paymentModeLabel(i.mode))));
                  return (
                    <tr
                      key={b.booking_id}
                      onClick={() => selectBooking(b)}
                      className={`${tableCls.tr} cursor-pointer ${isSel ? "bg-[#E9E2ED]/70 ring-1 ring-inset ring-royal" : ""}`}
                    >
                      <td className={`${tableCls.td} font-semibold text-plum`}>
                        <div>{b.txn_id}</div>
                        {modes.length > 0 && (
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {modes.map((m) => (
                              <span
                                key={m}
                                className="rounded bg-plum/10 px-1.5 py-0.5 text-[10px] font-medium text-plum"
                              >
                                {m}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className={`${tableCls.td} font-medium text-plum`}>{b.customer_name}</td>
                      <td className={`${tableCls.td} text-muted`}>{b.customer_phone}</td>
                      <td className={`${tableCls.td} font-semibold text-[#50365F]`}>#{b.booking_no}</td>
                      <td className={`${tableCls.td} text-muted`}>{fmtDate(b.event_date)}</td>
                      <td className={`${tableCls.td} money text-right`}>{inr(b.total_amount)}</td>
                      <td className={`${tableCls.td} money text-right font-semibold`}>{inr(b.total_paid)}</td>
                      <td
                        className={`${tableCls.td} money text-right font-semibold`}
                        style={{ color: b.refund_amount > 0 ? "#DC2626" : "#6B7280" }}
                      >
                        {inr(b.refund_amount)}
                      </td>
                      <td
                        className={`${tableCls.td} money text-right font-bold`}
                        style={{
                          color:
                            b.balance === null
                              ? "#6B7280"
                              : b.balance > 0
                                ? "#DC2626"
                                : "#16834A",
                        }}
                      >
                        {b.balance === null ? "N/A" : inr(b.balance)}
                      </td>
                      <td className={`${tableCls.td} text-center`}>
                        <span className={statusBadge(b.payment_status)}>{b.payment_status}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* 3 & 4. Selected Booking Details + Record Payment Form (ONLY visible after selection) */}
      {selectedBooking && (
        <div className="grid gap-6 lg:grid-cols-5">
          {/* 3. Selected Booking Details */}
          <section className={`${glassCard} p-6 lg:col-span-2`}>
            <div className="flex items-start justify-between border-b border-champagne/40 pb-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted">
                  {selectedBooking.txn_id} · Booking #{selectedBooking.booking_no}
                </p>
                <h2 className="font-heading text-xl font-semibold text-plum">{selectedBooking.customer_name}</h2>
                <p className="text-xs text-muted">{selectedBooking.customer_phone}</p>
              </div>
              <span className={statusBadge(selectedBooking.payment_status)}>{selectedBooking.payment_status}</span>
            </div>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Event Date</dt>
                <dd className="font-medium text-plum">{fmtDate(selectedBooking.event_date)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Hall</dt>
                <dd className="font-medium text-plum">{selectedBooking.hall_name}</dd>
              </div>
              <div className="flex justify-between border-t border-champagne/40 pt-2.5">
                <dt className="text-muted">Total Booking Amount</dt>
                <dd className="money font-semibold text-plum">{inr(selectedBooking.total_amount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Advance Received</dt>
                <dd className="money text-plum">{inr(selectedBooking.advance_received)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Subsequent Payments</dt>
                <dd className="money text-plum">{inr(selectedBooking.subsequent_received)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Original Collected</dt>
                <dd className="money text-plum">{inr(selectedBooking.original_paid)}</dd>
              </div>
              {selectedBooking.refund_amount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-red-700">Refund Processed</dt>
                  <dd className="money font-semibold text-red-600">−{inr(selectedBooking.refund_amount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="font-medium text-plum">Total Amount Paid (Net)</dt>
                <dd className="money font-bold text-plum">{inr(selectedBooking.total_paid)}</dd>
              </div>
              <div className="flex justify-between border-t border-champagne/40 pt-3 text-base">
                <dt className="font-semibold text-plum">Outstanding Balance</dt>
                <dd
                  className="money font-bold"
                  style={{
                    color:
                      selectedBooking.balance === null
                        ? "#6B7280"
                        : selectedBooking.balance > 0
                          ? "#DC2626"
                          : "#16834A",
                  }}
                >
                  {selectedBooking.balance === null ? "N/A" : inr(selectedBooking.balance)}
                </dd>
              </div>
            </dl>

            {!isStaff &&
              selectedBooking.booking_status === "cancelled" &&
              (selectedBooking.approved_refund ?? 0) > 0 &&
              selectedBooking.refund_amount === 0 && (
                <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 text-xs">
                  <p className="font-semibold text-plum">
                    Approved Cancellation Refund: {inr(selectedBooking.approved_refund ?? 0)}
                  </p>
                  <p className="mt-0.5 text-muted">
                    Click below once the refund has been paid to sync the refund transaction across the CRM.
                  </p>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setFormErr(null);
                      start(async () => {
                        const res = await markBookingRefundCompletedAction(selectedBooking.booking_id);
                        if (!res.ok) setFormErr(res.error ?? "Failed to process refund.");
                        else router.refresh();
                      });
                    }}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    {pending ? "Processing…" : "Process Approved Refund"}
                  </button>
                </div>
              )}
          </section>

          {/* 4. Record Payment Form */}
          <section className={`${glassCard} p-6 lg:col-span-3`}>
            <h2 className="font-heading text-lg font-semibold text-plum">Record Payment</h2>

            {/* Animated Success Banner */}
            {successInfo && (
              <div className="my-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-center gap-3">
                  <div className="animate-gpay-pop grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#16A34A]">
                    <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none" aria-hidden>
                      <path
                        d="M8 18.5L15 25.5L28 11.5"
                        stroke="#FFFFFF"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="animate-gpay-tick"
                      />
                    </svg>
                  </div>
                  <div>
                    <p className="font-semibold text-emerald-900">Payment Recorded Successfully</p>
                    <p className="text-xs text-emerald-800">
                      Received {inr(successInfo.amount)}
                      {successInfo.receiptNo ? ` · Receipt ${successInfo.receiptNo}` : ""}
                    </p>
                  </div>
                </div>
                {successInfo.receiptId && !isStaff && (
                  <Link href={`/admin/receipts/${successInfo.receiptId}`} className={btn.royal}>
                    <Receipt className="h-4 w-4 text-gold" />View / Print Receipt
                  </Link>
                )}
              </div>
            )}

            {formErr && (
              <div role="alert" className="my-3 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
                {formErr}
              </div>
            )}

            {/* Prominent Remaining Balance above amount input */}
            <div className="mt-3 flex items-center justify-between rounded-lg border border-champagne/60 bg-ivory px-4 py-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">Remaining Balance</span>
              <span
                className="money text-xl font-bold"
                style={{
                  color:
                    selectedBooking.balance === null
                      ? "#6B7280"
                      : selectedBooking.balance > 0
                        ? "#DC2626"
                        : "#16834A",
                }}
              >
                {selectedBooking.balance === null ? "N/A" : inr(selectedBooking.balance)}
              </span>
            </div>

            <form onSubmit={handleRecord} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Payment Type *</label>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as typeof kind)}
                    className={inputCls}
                  >
                    <option value="advance">Advance</option>
                    <option value="subsequent">Subsequent</option>
                    <option value="final">Final</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Payment Mode *</label>
                  <select value={mode} onChange={(e) => setMode(e.target.value)} className={inputCls}>
                    {PAYMENT_MODES_OPTIONS.map(([k, l]) => (
                      <option key={k} value={k}>{l}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Payment Amount (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Enter amount"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={txnDate}
                    onChange={(e) => setTxnDate(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-muted">Reference Number / UTR / Cheque Number</label>
                  <input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Optional"
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-muted">Notes</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional payment remarks"
                    className={inputCls}
                  />
                </div>
              </div>

              {!isStaff && selectedBooking.balance !== null && Number(amount) > selectedBooking.balance && (
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                  <input
                    type="checkbox"
                    checked={authorizeOverpay}
                    onChange={(e) => setAuthorizeOverpay(e.target.checked)}
                    className="h-4 w-4 accent-royal"
                  />
                  <span>Authorize overpayment above remaining balance ({inr(selectedBooking.balance)})</span>
                </label>
              )}

              {!isStaff && selectedBooking.booking_status === "cancelled" && (
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
                  <input
                    type="checkbox"
                    checked={authorizeCancelled}
                    onChange={(e) => setAuthorizeCancelled(e.target.checked)}
                    className="h-4 w-4 accent-royal"
                  />
                  <span>Booking is cancelled — explicitly authorize Admin payment entry</span>
                </label>
              )}

              <button disabled={pending} className={`${btn.primary} w-full py-2.5`}>
                {pending && <Loader2 className="h-4 w-4 animate-spin" />}
                Record Payment & Generate Receipt
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
