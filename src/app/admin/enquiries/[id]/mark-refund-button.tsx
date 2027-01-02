"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { markBookingRefundCompletedAction } from "@/app/admin/bookings/actions";

export function MarkRefundButton({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [mode, setMode] = useState("upi");
  const [error, setError] = useState<string | null>(null);

  function handleMarkCompleted() {
    setError(null);
    startTransition(async () => {
      const res = await markBookingRefundCompletedAction(bookingId, mode);
      if (!res.ok) {
        setError(res.error ?? "Failed to update refund status.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value)}
          aria-label="Refund Payment Method"
          className="rounded-lg border border-champagne/70 bg-white px-2.5 py-1.5 text-xs text-plum"
        >
          <option value="upi">UPI</option>
          <option value="bank_transfer">Bank Transfer</option>
          <option value="card">Card</option>
          <option value="cash">Cash</option>
        </select>
        <button
          type="button"
          disabled={pending}
          onClick={handleMarkCompleted}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          {pending ? "Updating…" : "Mark Refund Completed"}
        </button>
      </div>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
