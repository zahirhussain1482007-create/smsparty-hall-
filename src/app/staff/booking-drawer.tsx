"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { EVENT_TYPES, PAYMENT_MODES, VENDOR_CATEGORIES } from "@/lib/constants";
import { btn, inputCls, inr } from "@/components/ui";
import { createStaffBookingAction } from "./actions";

export type StaffHall = { id: string; name: string; capacity: number | null };
export type StaffVendor = {
  id: string;
  name: string;
  category: string;
  commission_type: string;
  commission_rate: number | null;
  commission_fixed: number | null;
  commission_agreement: string | null;
  services: string[];
};

export type BookingConfirmedInfo = {
  bookingId?: string;
  bookingNo?: number;
  customerName: string;
  eventDate: string;
  hallName: string;
  status: string;
};

export function BookingDrawer({
  open,
  onClose,
  onConfirmed,
  halls,
  vendors,
  initialDate,
  initialHallId,
  initialStart,
  initialEnd,
}: {
  open: boolean;
  onClose: () => void;
  onConfirmed: (info: BookingConfirmedInfo) => void;
  halls: StaffHall[];
  vendors: StaffVendor[];
  initialDate: string;
  initialHallId: string;
  initialStart: string;
  initialEnd: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Customer
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  // Event
  const [eventType, setEventType] = useState(EVENT_TYPES[0]);
  const [eventDate, setEventDate] = useState(initialDate);
  const [startTime, setStartTime] = useState(initialStart);
  const [endTime, setEndTime] = useState(initialEnd);
  const [hallId, setHallId] = useState(initialHallId || halls[0]?.id || "");
  const [guestCount, setGuestCount] = useState("");
  const [requirements, setRequirements] = useState("");

  // Booking & payment
  const [bookingMode, setBookingMode] = useState<"confirmed" | "provisional" | "special" | "enquiry">("confirmed");
  const [totalAmount, setTotalAmount] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState("upi");
  const [notes, setNotes] = useState("");

  // Additional services: map category -> { checked, vendorId, agreedAmount }
  const [selectedServices, setSelectedServices] = useState<
    Record<string, { checked: boolean; vendorId: string; agreedAmount: string }>
  >({});

  // Reminder option
  const [scheduleReminder, setScheduleReminder] = useState(false);
  const [reminderDate, setReminderDate] = useState(initialDate);
  const [reminderTime, setReminderTime] = useState("10:00");
  const [reminderDesc, setReminderDesc] = useState("");

  if (!open) return null;

  const activeCategories = VENDOR_CATEGORIES.filter(([cat]) => vendors.some((v) => v.category === cat));
  const totalNum = Number(totalAmount) || 0;
  const advNum = Number(advanceAmount) || 0;
  const remaining = Math.max(totalNum - advNum, 0);

  function toggleCategory(cat: string, checked: boolean) {
    const firstVendor = vendors.find((v) => v.category === cat)?.id ?? "";
    setSelectedServices((prev) => ({
      ...prev,
      [cat]: { checked, vendorId: prev[cat]?.vendorId || firstVendor, agreedAmount: prev[cat]?.agreedAmount || "" },
    }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const services = Object.entries(selectedServices)
      .filter(([, val]) => val.checked && val.vendorId)
      .map(([category, val]) => ({
        category,
        vendor_id: val.vendorId,
        agreed_amount: val.agreedAmount ? Number(val.agreedAmount) : null,
      }));

    start(async () => {
      const res = await createStaffBookingAction({
        customer_name: customerName,
        phone,
        email,
        address,
        event_type: eventType,
        event_date: eventDate,
        start_time: startTime,
        end_time: endTime,
        hall_id: hallId,
        guest_count: guestCount ? Number(guestCount) : null,
        requirements,
        booking_mode: bookingMode,
        total_amount: totalNum,
        advance_amount: advNum,
        payment_mode: paymentMode,
        notes,
        services,
        schedule_reminder: scheduleReminder,
        reminder_date: reminderDate,
        reminder_time: reminderTime,
        reminder_description: reminderDesc,
      });
      if (!res.ok) {
        setError(res.error ?? "Could not save booking.");
      } else {
        const hallName = halls.find((h) => h.id === hallId)?.name ?? "Hall";
        router.refresh();
        onConfirmed({
          bookingId: res.bookingId,
          bookingNo: res.bookingNo,
          customerName: customerName.trim(),
          eventDate,
          hallName,
          status: res.status ?? "CONFIRMED",
        });
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-plum/50">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-xl">
        <header className="flex items-center justify-between border-b border-champagne bg-royal px-6 py-4 text-white">
          <div>
            <h2 className="font-heading text-xl font-semibold !text-white">New Booking / Enquiry</h2>
            <p className="text-xs text-champagne">Saves directly to S.M.S Party Hall database</p>
          </div>
          <button onClick={onClose} aria-label="Close drawer" className="rounded p-1.5 text-white/80 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 space-y-6 overflow-y-auto p-6">
          {error && (
            <div role="alert" className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
              {error}
            </div>
          )}

          {/* Customer Details */}
          <fieldset className="space-y-3 rounded-lg border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-base font-semibold text-royal">Customer Details</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer name *"
                className={inputCls}
              />
              <input
                required
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Mobile number (10 digits) *"
                className={inputCls}
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (optional)"
                className={inputCls}
              />
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Address (optional)"
                className={inputCls}
              />
            </div>
          </fieldset>

          {/* Event Details */}
          <fieldset className="space-y-3 rounded-lg border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-base font-semibold text-royal">Event Details</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Hall *</label>
                <select required value={hallId} onChange={(e) => setHallId(e.target.value)} className={inputCls}>
                  {halls.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}{h.capacity ? ` (${h.capacity} guests)` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Event type *</label>
                <select required value={eventType} onChange={(e) => setEventType(e.target.value)} className={inputCls}>
                  {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Event date *</label>
                <input type="date" required value={eventDate} onChange={(e) => setEventDate(e.target.value)} className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Start *</label>
                  <input type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">End *</label>
                  <input type="time" required value={endTime} onChange={(e) => setEndTime(e.target.value)} className={inputCls} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Expected guests</label>
                <input type="number" min={1} value={guestCount} onChange={(e) => setGuestCount(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Special requirements</label>
                <input value={requirements} onChange={(e) => setRequirements(e.target.value)} className={inputCls} />
              </div>
            </div>
          </fieldset>

          {/* Additional Services & Existing Vendors */}
          <fieldset className="space-y-3 rounded-lg border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-base font-semibold text-royal">Additional Services & Vendors</legend>
            {activeCategories.length === 0 ? (
              <p className="text-xs text-muted">No active vendors configured by Admin yet.</p>
            ) : (
              <div className="space-y-3">
                {activeCategories.map(([cat, label]) => {
                  const catVendors = vendors.filter((v) => v.category === cat);
                  const state = selectedServices[cat] ?? { checked: false, vendorId: "", agreedAmount: "" };
                  const chosenVendor = catVendors.find((v) => v.id === state.vendorId);
                  return (
                    <div key={cat} className="rounded-md border border-champagne/60 bg-white p-3">
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-plum">
                        <input
                          type="checkbox"
                          checked={state.checked}
                          onChange={(e) => toggleCategory(cat, e.target.checked)}
                          className="h-4 w-4 accent-royal"
                        />
                        <span>{label}</span>
                        <span className="ml-auto text-xs text-muted">{catVendors.length} vendor{catVendors.length === 1 ? "" : "s"}</span>
                      </label>

                      {state.checked && (
                        <div className="mt-3 grid gap-2 border-t border-champagne/40 pt-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] text-muted">Select existing vendor</label>
                            <select
                              value={state.vendorId}
                              onChange={(e) =>
                                setSelectedServices((p) => ({ ...p, [cat]: { ...state, vendorId: e.target.value } }))
                              }
                              className={`${inputCls} py-1.5 text-xs`}
                            >
                              {catVendors.map((v) => (
                                <option key={v.id} value={v.id}>{v.name}</option>
                              ))}
                            </select>
                            {chosenVendor && (
                              <p className="mt-1 text-[11px] text-muted">
                                {chosenVendor.commission_agreement ||
                                  (chosenVendor.services[0] ?? "Standard partner pricing")}
                              </p>
                            )}
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] text-muted">Agreed service amount (₹)</label>
                            <input
                              type="number"
                              min={0}
                              placeholder="Optional"
                              value={state.agreedAmount}
                              onChange={(e) =>
                                setSelectedServices((p) => ({ ...p, [cat]: { ...state, agreedAmount: e.target.value } }))
                              }
                              className={`${inputCls} py-1.5 text-xs`}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </fieldset>

          {/* Booking Details */}
          <fieldset className="space-y-3 rounded-lg border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-base font-semibold text-royal">Booking & Payment</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Booking status *</label>
                <select
                  value={bookingMode}
                  onChange={(e) => setBookingMode(e.target.value as typeof bookingMode)}
                  className={inputCls}
                >
                  <option value="confirmed">Confirmed booking (Red)</option>
                  <option value="provisional">Provisional hold (Yellow)</option>
                  <option value="enquiry">Enquiry / Temporary hold (Yellow)</option>
                  <option value="special">Special event / Reserved (Purple)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Payment method</label>
                <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className={inputCls}>
                  {PAYMENT_MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              {bookingMode !== "enquiry" && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Total agreed amount (₹) *</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Advance amount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={advanceAmount}
                      onChange={(e) => setAdvanceAmount(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-between rounded-md bg-white px-3 py-2 text-sm border border-champagne/60">
                    <span className="text-muted">Remaining Balance</span>
                    <span className="money text-royal">{inr(remaining)}</span>
                  </div>
                </>
              )}
            </div>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Booking notes…"
              className={inputCls}
            />
          </fieldset>

          {/* Optional Follow-up Reminder */}
          <div className="rounded-lg border border-champagne/60 bg-ivory/40 p-4">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={scheduleReminder}
                onChange={(e) => setScheduleReminder(e.target.checked)}
                className="h-4 w-4 accent-royal"
              />
              <span>Schedule a follow-up reminder</span>
            </label>
            {scheduleReminder && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <input type="date" value={reminderDate} onChange={(e) => setReminderDate(e.target.value)} className={inputCls} />
                <input type="time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} className={inputCls} />
                <input
                  value={reminderDesc}
                  onChange={(e) => setReminderDesc(e.target.value)}
                  placeholder="Reminder note (e.g. Call for balance or decor confirmation)"
                  className={`${inputCls} sm:col-span-2`}
                />
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className={`${btn.secondary} flex-1`}>Cancel</button>
            <button disabled={pending} className={`${btn.primary} flex-1`}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />} Save Booking
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
