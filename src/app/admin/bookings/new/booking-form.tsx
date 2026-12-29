"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { btn, inputCls } from "@/components/ui";
import { EVENT_TYPES, PAYMENT_MODES } from "@/lib/constants";
import { createBooking, type BookingFormState } from "../actions";

type Opt = { id: string; label: string };

export function BookingForm({
  customers,
  halls,
  packages,
  prefill,
}: {
  customers: Opt[];
  halls: Opt[];
  packages: { id: string; name: string; base_price: number | null }[];
  prefill?: {
    enquiry_id?: string;
    customer_id?: string;
    event_category?: string;
    event_date?: string;
    hall_id?: string;
    guest_count?: number | null;
    notes?: string | null;
  };
}) {
  const [state, action, pending] = useActionState<BookingFormState | undefined, FormData>(createBooking, undefined);

  return (
    <form action={action} className="space-y-6">
      {prefill?.enquiry_id && <input type="hidden" name="enquiry_id" value={prefill.enquiry_id} />}
      {state?.error && (
        <p role="alert" className="rounded-md bg-danger/10 p-3 text-sm text-danger">
          {state.error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-sm font-medium">Customer *</label>
          <select name="customer_id" required defaultValue={prefill?.customer_id ?? ""} className={inputCls}>
            <option value="" disabled>Select customer…</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Hall *</label>
          <select name="hall_id" required defaultValue={prefill?.hall_id ?? ""} className={inputCls}>
            <option value="" disabled>Select hall…</option>
            {halls.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Event category *</label>
          <select name="event_category" required defaultValue={prefill?.event_category ?? ""} className={inputCls}>
            <option value="" disabled>Select category…</option>
            {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Event date *</label>
          <input name="event_date" type="date" required min={new Date().toLocaleDateString("en-CA")} defaultValue={prefill?.event_date ?? ""} className={inputCls} />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-sm font-medium">Start time *</label>
            <input name="start_time" type="time" required defaultValue="09:00" className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">End time *</label>
            <input name="end_time" type="time" required defaultValue="22:00" className={inputCls} />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Guest count</label>
          <input name="guest_count" type="number" min={1} defaultValue={prefill?.guest_count ?? ""} className={inputCls} />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Package (optional)</label>
          <select name="package_id" defaultValue="" className={inputCls}>
            <option value="">Custom / None</option>
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}{p.base_price != null ? ` (₹${Number(p.base_price).toLocaleString("en-IN")})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Total agreed amount (₹) *</label>
          <input name="total_amount" type="number" min={0} step="0.01" required className={inputCls} />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Booking status</label>
          <select name="status" defaultValue="provisional" className={inputCls}>
            <option value="provisional">Provisional</option>
            <option value="confirmed">Confirmed (locks hall)</option>
          </select>
        </div>
      </div>

      <fieldset className="grid gap-4 rounded-md border border-champagne/60 bg-ivory/60 p-4 sm:grid-cols-3">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">Initial Advance (optional)</legend>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Advance received (₹)</label>
          <input name="advance_amount" type="number" min={0} step="0.01" defaultValue="0" className={inputCls} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Payment mode</label>
          <select name="payment_mode" defaultValue="upi" className={inputCls}>
            {PAYMENT_MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Reference / UTR</label>
          <input name="payment_reference" placeholder="Optional" className={inputCls} />
        </div>
      </fieldset>

      <div>
        <label className="mb-1 block text-sm font-medium">Booking notes</label>
        <textarea name="notes" rows={3} defaultValue={prefill?.notes ?? ""} className={inputCls} />
      </div>

      <button disabled={pending} className={btn.primary}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        {prefill?.enquiry_id ? "Convert Enquiry to Booking" : "Save Booking"}
      </button>
    </form>
  );
}
