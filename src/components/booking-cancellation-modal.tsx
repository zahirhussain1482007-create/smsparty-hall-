"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, Loader2, X } from "lucide-react";
import { clsx } from "clsx";
import { btn, fmtDate, inputCls, inr } from "@/components/ui";
import { cancelBookingWithRefundAction } from "@/app/admin/bookings/actions";

export type CancellableBookingInfo = {
  id: string;
  booking_no: number;
  customer_name: string;
  event_category: string;
  event_date: string;
  total_amount: number;
  total_paid: number;
};

export function BookingCancellationModal({
  booking,
  open,
  onClose,
  onSuccess,
}: {
  booking: CancellableBookingInfo | null;
  open: boolean;
  onClose: () => void;
  onSuccess: (enquiryId?: string | null) => void;
}) {
  const [refundApplicable, setRefundApplicable] = useState<boolean>(false);
  const [refundAmountInput, setRefundAmountInput] = useState<string>("");
  const [refundMode, setRefundMode] = useState<string>("upi");
  const [reason, setReason] = useState<string>("");
  const [confirmStep, setConfirmStep] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<boolean>(false);
  const [pending, startTransition] = useTransition();

  if (!open || !booking) return null;

  const parsedRefund = refundApplicable ? Math.max(0, Number(refundAmountInput) || 0) : 0;
  const exceedsPaid = refundApplicable && parsedRefund > booking.total_paid;
  const invalidRefund = refundApplicable && parsedRefund <= 0;
  const nonRefundableAmount = Math.max(0, booking.total_amount - parsedRefund);

  function resetAndClose() {
    setConfirmStep(false);
    setError(null);
    setDone(false);
    onClose();
  }

  function handleProceedToConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!booking) return;
    setError(null);
    if (refundApplicable) {
      if (parsedRefund <= 0) {
        setError("Please enter a valid refund amount greater than ₹0, or select No Refund.");
        return;
      }
      if (parsedRefund > booking.total_paid) {
        setError(
          `Refund amount (${inr(parsedRefund)}) cannot exceed the total amount paid (${inr(booking.total_paid)}).`,
        );
        return;
      }
    }
    setConfirmStep(true);
  }

  function handleConfirmCancellation() {
    if (!booking) return;
    setError(null);
    startTransition(async () => {
      const res = await cancelBookingWithRefundAction({
        bookingId: booking.id,
        refundApplicable,
        refundAmount: parsedRefund,
        refundMode,
        reason,
      });
      if (!res.ok) {
        setError(res.error ?? "Unable to cancel booking.");
        setConfirmStep(false);
        return;
      }
      setDone(true);
      setTimeout(() => {
        setDone(false);
        setConfirmStep(false);
        setRefundApplicable(false);
        setRefundAmountInput("");
        setReason("");
        onSuccess(res.enquiryId);
      }, 900);
    });
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#302039]/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-champagne/70 bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-champagne/40 bg-[#302039] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-red-500/20 text-red-300">
              <AlertTriangle className="h-4 w-4" />
            </span>
            <div>
              <h3 className="font-heading text-base font-semibold !text-white">Booking Cancellation</h3>
              <p className="text-xs text-white/75">
                Booking #{String(booking.booking_no).padStart(3, "0")} · {booking.customer_name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            disabled={pending}
            aria-label="Close cancellation dialog"
            className="rounded-md p-1 text-white/80 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {done ? (
          <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h4 className="font-heading text-lg font-semibold text-plum">Booking Cancelled &amp; Synced</h4>
            <p className="text-sm text-muted">
              Status updated to <span className="font-semibold text-red-700">Cancelled</span> and synced with Order Management.
            </p>
          </div>
        ) : (
          <form onSubmit={handleProceedToConfirm} className="max-h-[82vh] space-y-4 overflow-y-auto p-5 text-sm">
            {/* Booking Summary */}
            <div className="rounded-xl border border-champagne/60 bg-ivory/80 p-4">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:text-sm">
                <div>
                  <dt className="text-muted">Booking ID</dt>
                  <dd className="font-semibold text-plum">#{String(booking.booking_no).padStart(3, "0")}</dd>
                </div>
                <div>
                  <dt className="text-muted">Customer Name</dt>
                  <dd className="font-semibold text-plum">{booking.customer_name}</dd>
                </div>
                <div>
                  <dt className="text-muted">Event / Function</dt>
                  <dd className="font-medium text-plum">{booking.event_category}</dd>
                </div>
                <div>
                  <dt className="text-muted">Booking Date</dt>
                  <dd className="font-medium text-plum">{fmtDate(booking.event_date)}</dd>
                </div>
                <div>
                  <dt className="text-muted">Total Booking Amount</dt>
                  <dd className="money font-semibold text-plum">{inr(booking.total_amount)}</dd>
                </div>
                <div>
                  <dt className="text-muted">Total Amount Paid</dt>
                  <dd className="money font-semibold text-emerald-700">{inr(booking.total_paid)}</dd>
                </div>
              </dl>
            </div>

            {!confirmStep ? (
              <>
                {/* Refund Selection */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">Refund Selection</p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRefundApplicable(true);
                        setError(null);
                      }}
                      className={clsx(
                        "rounded-xl border p-3 text-left transition-all",
                        refundApplicable
                          ? "border-[#D6B875] bg-amber-50/70 ring-2 ring-[#D6B875]/60"
                          : "border-champagne/60 bg-white hover:bg-ivory/60",
                      )}
                    >
                      <p className="font-semibold text-plum">Refund Applicable</p>
                      <p className="mt-0.5 text-xs text-muted">Enter partial or full refund up to {inr(booking.total_paid)}</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRefundApplicable(false);
                        setRefundAmountInput("0");
                        setError(null);
                      }}
                      className={clsx(
                        "rounded-xl border p-3 text-left transition-all",
                        !refundApplicable
                          ? "border-[#D6B875] bg-ivory ring-2 ring-[#D6B875]/60"
                          : "border-champagne/60 bg-white hover:bg-ivory/60",
                      )}
                    >
                      <p className="font-semibold text-plum">No Refund</p>
                      <p className="mt-0.5 text-xs text-muted">Refund amount ₹0 · Cancel without refund</p>
                    </button>
                  </div>
                </div>

                {refundApplicable && (
                  <div className="space-y-3 rounded-xl border border-amber-300/70 bg-amber-50/40 p-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-plum">
                        Refund Amount (₹) — Max {inr(booking.total_paid)}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={booking.total_paid}
                        step="1"
                        value={refundAmountInput}
                        onChange={(e) => {
                          setRefundAmountInput(e.target.value);
                          setError(null);
                        }}
                        placeholder="Enter refund amount"
                        className={inputCls}
                        required
                      />
                      {exceedsPaid && (
                        <p className="mt-1 text-xs font-medium text-red-600">
                          Refund amount cannot exceed total amount paid ({inr(booking.total_paid)}).
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-plum">
                        Refund Payment Method
                      </label>
                      <select
                        value={refundMode}
                        onChange={(e) => setRefundMode(e.target.value)}
                        className={inputCls}
                      >
                        <option value="upi">UPI (Bank / Digital)</option>
                        <option value="bank_transfer">Bank Transfer (Bank / Digital)</option>
                        <option value="card">Card (Bank / Digital)</option>
                        <option value="cash">Cash</option>
                      </select>
                    </div>
                    <div className="flex items-center justify-between border-t border-amber-200/80 pt-2 text-xs sm:text-sm">
                      <span className="text-muted">Remaining Non-refundable Amount</span>
                      <span className="money font-bold text-plum">{inr(nonRefundableAmount)}</span>
                    </div>
                  </div>
                )}

                {!refundApplicable && (
                  <div className="flex items-center justify-between rounded-xl border border-champagne/50 bg-ivory/60 px-4 py-2.5 text-xs sm:text-sm">
                    <span className="text-muted">Refund Amount: <b className="text-plum">₹0</b></span>
                    <span className="text-muted">Non-refundable: <b className="money text-plum">{inr(booking.total_amount)}</b></span>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">
                    Cancellation Reason (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g., Customer request, date postponed, family emergency..."
                    className={inputCls}
                  />
                </div>

                {error && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <button type="button" onClick={resetAndClose} className={`${btn.secondary} flex-1`}>
                    Go Back
                  </button>
                  <button
                    type="submit"
                    disabled={exceedsPaid || invalidRefund}
                    className="flex-1 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Confirm Cancellation
                  </button>
                </div>
              </>
            ) : (
              /* Final Confirmation Step */
              <div className="space-y-4">
                <div className="rounded-xl border border-red-200 bg-red-50/80 p-4">
                  <h4 className="font-semibold text-red-800">Final Confirmation Required</h4>
                  <p className="mt-1 text-xs text-red-700">
                    Are you sure you want to cancel Booking #{String(booking.booking_no).padStart(3, "0")} for{" "}
                    <b>{booking.customer_name}</b>? The booking will remain visible in red on the calendar, hall slots will be released, and this cancellation will sync to Order Management.
                  </p>
                  <dl className="mt-3 space-y-1 border-t border-red-200/80 pt-2.5 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-red-700">Original Amount</dt>
                      <dd className="money font-semibold text-plum">{inr(booking.total_amount)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-red-700">Refund Amount</dt>
                      <dd className="money font-semibold text-orange-700">{inr(parsedRefund)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-red-700">Non-refundable Amount</dt>
                      <dd className="money font-semibold text-plum">{inr(nonRefundableAmount)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-red-700">Refund Status</dt>
                      <dd className="font-semibold text-plum">
                        {parsedRefund > 0 ? "Not yet processed" : "No Refund"}
                      </dd>
                    </div>
                  </dl>
                </div>

                {error && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setConfirmStep(false)}
                    className={`${btn.secondary} flex-1`}
                  >
                    Go Back
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={handleConfirmCancellation}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-red-700 disabled:opacity-60"
                  >
                    {pending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {pending ? "Cancelling…" : "Yes, Cancel Booking"}
                  </button>
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
