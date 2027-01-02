"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Minus, Plus, Sun, Sunset, Trash2, X } from "lucide-react";
import { clsx } from "clsx";
import { EVENT_TYPES, PAYMENT_MODES } from "@/lib/constants";
import { btn, inputCls, inr } from "@/components/ui";
import {
  areAllFloorsBooked,
  calculateBookingTotals,
  DEFAULT_FLOORS,
  DEFAULT_ROOM_PRICING,
  derivePaymentStatus,
  expandCoupledFloorIds,
  getComplimentaryRooms,
  isFirstOrSecondFloor,
  type BookingSession,
  type FloorConfig,
  type RoomPricingConfig,
} from "@/lib/booking-pricing";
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
export type BookedFloorSlot = {
  floor_id: string;
  event_date: string;
  session: "morning" | "evening";
};

export type BookingConfirmedInfo = {
  bookingId?: string;
  bookingNo?: number;
  bookingReceiptId?: string;
  bookingReceiptNo?: string;
  customerName: string;
  eventDate: string;
  hallName: string;
  sessionLabel?: string;
  floorNames?: string[];
  finalAmount?: number;
  status: string;
};

type ExtraRoomRow = { id: string; type: "ac" | "non_ac"; qty: number };

export function BookingDrawer({
  open,
  onClose,
  onConfirmed,
  halls,
  floors = DEFAULT_FLOORS,
  roomPricing = DEFAULT_ROOM_PRICING,
  bookedFloorSlots = [],
  vendors,
  initialDate,
  initialHallId,
  isAdmin = true,
}: {
  open: boolean;
  onClose: () => void;
  onConfirmed: (info: BookingConfirmedInfo) => void;
  halls: StaffHall[];
  floors?: FloorConfig[];
  roomPricing?: RoomPricingConfig;
  bookedFloorSlots?: BookedFloorSlot[];
  vendors: StaffVendor[];
  initialDate: string;
  initialHallId: string;
  initialStart?: string;
  initialEnd?: string;
  isAdmin?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // 1. Customer Details
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  // 2. Event Details & 3. Event Date
  const [eventType, setEventType] = useState(EVENT_TYPES[0]);
  const [eventDate, setEventDate] = useState(initialDate);
  const [guestCount, setGuestCount] = useState("");
  const [requirements, setRequirements] = useState("");

  // 4. Morning / Evening Session
  const [session, setSession] = useState<BookingSession>("morning");

  // 5. Hall & Floor Selection (initially empty, user clicks + Add Floor)
  const [hallId, setHallId] = useState(initialHallId || halls[0]?.id || "");
  const [selectedFloorIds, setSelectedFloorIds] = useState<string[]>([]);

  // 7. Additional Room Management
  const [extraRooms, setExtraRooms] = useState<ExtraRoomRow[]>([]);

  // 8. Vendor Services (existing vendors only, no financial negotiation)
  const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
  const [showVendorPicker, setShowVendorPicker] = useState(false);

  // 9 & 10. Charges & Discount
  const [otherCharges, setOtherCharges] = useState("0");
  const [discountAmount, setDiscountAmount] = useState("0");

  // 11. Booking Date & Advance Payment Details
  const todayYmd = new Date().toLocaleDateString("en-CA");
  const [bookingDate, setBookingDate] = useState(todayYmd);
  const [advanceAmount, setAdvanceAmount] = useState("0");
  const [advancePaymentDate, setAdvancePaymentDate] = useState(todayYmd);
  const [paymentMode, setPaymentMode] = useState("upi");
  const [paymentReference, setPaymentReference] = useState("");
  const [notes, setNotes] = useState("");

  // Optional Follow-up Reminder
  const [scheduleReminder, setScheduleReminder] = useState(false);
  const [reminderDate, setReminderDate] = useState(initialDate);
  const [reminderTime, setReminderTime] = useState("10:00");
  const [reminderDesc, setReminderDesc] = useState("");

  // Real-time per-floor availability on selected eventDate
  const bookedMorningIds = useMemo(
    () => new Set(bookedFloorSlots.filter((s) => s.event_date === eventDate && s.session === "morning").map((s) => s.floor_id)),
    [bookedFloorSlots, eventDate],
  );
  const bookedEveningIds = useMemo(
    () => new Set(bookedFloorSlots.filter((s) => s.event_date === eventDate && s.session === "evening").map((s) => s.floor_id)),
    [bookedFloorSlots, eventDate],
  );

  const isFloorAvailable = (floorId: string, targetSession: BookingSession) => {
    if (targetSession === "morning") return !bookedMorningIds.has(floorId);
    if (targetSession === "evening") return !bookedEveningIds.has(floorId);
    return !bookedMorningIds.has(floorId) && !bookedEveningIds.has(floorId);
  };

  const morningFreeCount = floors.filter((f) => !bookedMorningIds.has(f.id)).length;
  const eveningFreeCount = floors.filter((f) => !bookedEveningIds.has(f.id)).length;

  // 6. Complimentary Rooms (2 if all floors booked OR eligible event like Reception/Marriage/Engagement)
  const allFloorsSelected = areAllFloorsBooked(selectedFloorIds, floors);
  const complimentaryCount = selectedFloorIds.length > 0
    ? getComplimentaryRooms(eventType, roomPricing.two_room_event_types, allFloorsSelected)
    : 0;

  // Additional Room totals
  const acCount = extraRooms.filter((r) => r.type === "ac").reduce((s, r) => s + r.qty, 0);
  const nonAcCount = extraRooms.filter((r) => r.type === "non_ac").reduce((s, r) => s + r.qty, 0);

  // Selected floor objects
  const selectedFloorObjects = selectedFloorIds
    .map((id) => floors.find((f) => f.id === id))
    .filter((f): f is FloorConfig => Boolean(f));

  const totals = calculateBookingTotals({
    selectedFloors: selectedFloorObjects,
    session,
    acRooms: acCount,
    nonAcRooms: nonAcCount,
    acRoomPrice: roomPricing.ac_room_price,
    nonAcRoomPrice: roomPricing.non_ac_room_price,
    otherCharges: Number(otherCharges) || 0,
    discount: isAdmin ? Number(discountAmount) || 0 : 0,
  });

  const advNum = Math.max(0, Number(advanceAmount) || 0);
  const outstanding = Math.max(totals.finalAmount - advNum, 0);
  const payStatus = derivePaymentStatus(totals.finalAmount, advNum);

  if (!open) return null;

  function addFloorEntry() {
    if (selectedFloorIds.length >= floors.length) return;
    const nextAvailable = floors.find((f) => {
      if (selectedFloorIds.includes(f.id) || !isFloorAvailable(f.id, session)) return false;
      if (isFirstOrSecondFloor(f)) {
        const coupled = floors.filter(isFirstOrSecondFloor);
        return coupled.every((cf) => isFloorAvailable(cf.id, session));
      }
      return true;
    });
    if (!nextAvailable) {
      setError(`No more available floors for the ${session} session on ${eventDate}.`);
      return;
    }
    setError(null);
    setSelectedFloorIds((prev) => expandCoupledFloorIds([...prev, nextAvailable.id], floors));
  }

  function removeFloorEntry(fid: string) {
    const target = floors.find((f) => f.id === fid);
    setSelectedFloorIds((prev) => {
      const next = target && isFirstOrSecondFloor(target)
        ? prev.filter((id) => {
            const obj = floors.find((f) => f.id === id);
            return !obj || !isFirstOrSecondFloor(obj);
          })
        : prev.filter((id) => id !== fid);
      if (next.length === 0) setExtraRooms([]);
      return next;
    });
  }

  function addExtraRoomRow() {
    setExtraRooms((prev) => [...prev, { id: `${Date.now()}-${prev.length}`, type: "ac", qty: 1 }]);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (eventDate < todayYmd) {
      setError("Past dates cannot be booked. Please select today or a future date.");
      return;
    }
    if (selectedFloorIds.length === 0) {
      setError("Please add at least one floor using '+ Add Floor'.");
      return;
    }
    const disc = Number(discountAmount) || 0;
    if (disc < 0) {
      setError("Discount cannot be negative.");
      return;
    }
    if (disc > totals.subtotal) {
      setError("Discount cannot exceed the subtotal.");
      return;
    }
    if (advNum > totals.finalAmount) {
      setError("Advance payment cannot exceed the final booking amount.");
      return;
    }

    start(async () => {
      const res = await createStaffBookingAction({
        customer_name: customerName,
        phone,
        email,
        address,
        event_type: eventType,
        event_date: eventDate,
        session,
        hall_id: hallId,
        floor_ids: selectedFloorIds,
        guest_count: guestCount ? Number(guestCount) : null,
        requirements,
        ac_rooms: acCount,
        non_ac_rooms: nonAcCount,
        other_charges: Number(otherCharges) || 0,
        discount_amount: isAdmin ? disc : 0,
        booking_date: bookingDate,
        advance_amount: advNum,
        advance_payment_date: advancePaymentDate,
        payment_mode: paymentMode,
        payment_reference: paymentReference,
        notes,
        vendor_ids: selectedVendorIds,
        schedule_reminder: scheduleReminder,
        reminder_date: reminderDate,
        reminder_time: reminderTime,
        reminder_description: reminderDesc,
      });

      if (!res.ok) {
        setError(res.error ?? "Could not save booking.");
      } else {
        const hallName = halls.find((h) => h.id === hallId)?.name ?? "SMS Party Hall";
        router.refresh();
        onConfirmed({
          bookingId: res.bookingId,
          bookingNo: res.bookingNo,
          bookingReceiptId: res.bookingReceiptId,
          bookingReceiptNo: res.bookingReceiptNo,
          customerName: customerName.trim(),
          eventDate,
          hallName,
          sessionLabel: res.sessionLabel,
          floorNames: res.floorNames,
          finalAmount: res.finalAmount,
          status: res.status ?? "CONFIRMED",
        });
      }
    });
  }

  const availableVendorsToAdd = vendors.filter((v) => !selectedVendorIds.includes(v.id));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-plum/50 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-champagne bg-[#302039] px-6 py-4 text-white">
          <div>
            <h2 className="font-heading text-xl font-semibold !text-white">New Hall Booking</h2>
            <p className="text-xs text-champagne">Session, floor, room allocation &amp; automatic booking receipt</p>
          </div>
          <button onClick={onClose} aria-label="Close drawer" className="rounded p-1.5 text-white/80 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
          {error && (
            <div role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm font-medium text-danger">
              {error}
            </div>
          )}

          {/* 1. Customer Details */}
          <fieldset className="space-y-3 rounded-xl border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-sm font-semibold uppercase tracking-wide text-royal">
              1. Customer Details
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer name *" className={inputCls} />
              <input required inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile number (10 digits) *" className={inputCls} />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" className={inputCls} />
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address (optional)" className={inputCls} />
            </div>
          </fieldset>

          {/* 2 & 3. Event Details & Event Date */}
          <fieldset className="space-y-3 rounded-xl border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-sm font-semibold uppercase tracking-wide text-royal">
              2. Event Details &amp; Date
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Event Type *</label>
                <select required value={eventType} onChange={(e) => setEventType(e.target.value)} className={inputCls}>
                  {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Event Date *</label>
                <input
                  type="date"
                  required
                  min={todayYmd}
                  value={eventDate}
                  onChange={(e) => {
                    setEventDate(e.target.value);
                    setSelectedFloorIds([]); // Reset floors when date changes so availability re-validates
                  }}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Expected Guests</label>
                <input type="number" min={1} value={guestCount} onChange={(e) => setGuestCount(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Special Requirements</label>
                <input value={requirements} onChange={(e) => setRequirements(e.target.value)} className={inputCls} />
              </div>
            </div>
          </fieldset>

          {/* 4. Morning / Evening Session Selection */}
          <fieldset className="space-y-3 rounded-xl border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-sm font-semibold uppercase tracking-wide text-royal">
              3. Session Selection
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setSession("morning");
                  setSelectedFloorIds((prev) => prev.filter((id) => !bookedMorningIds.has(id)));
                }}
                className={clsx(
                  "rounded-xl border p-3.5 text-left transition-all",
                  session === "morning"
                    ? "border-[#D6B875] bg-[#302039] text-white shadow-sm"
                    : "border-champagne/60 bg-white text-plum hover:border-[#D6B875]",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-semibold">
                    <Sun className="h-4 w-4 text-[#D6B875]" />Morning Session
                  </span>
                  {session === "morning" && <Check className="h-4 w-4 text-emerald-400" />}
                </div>
                <p className={clsx("mt-1 text-xs", session === "morning" ? "text-champagne" : "text-muted")}>
                  08:00 AM – 02:00 PM · {morningFreeCount} of {floors.length} floors free
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSession("evening");
                  setSelectedFloorIds((prev) => prev.filter((id) => !bookedEveningIds.has(id)));
                }}
                className={clsx(
                  "rounded-xl border p-3.5 text-left transition-all",
                  session === "evening"
                    ? "border-[#D6B875] bg-[#302039] text-white shadow-sm"
                    : "border-champagne/60 bg-white text-plum hover:border-[#D6B875]",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-semibold">
                    <Sunset className="h-4 w-4 text-[#D6B875]" />Evening Session
                  </span>
                  {session === "evening" && <Check className="h-4 w-4 text-emerald-400" />}
                </div>
                <p className={clsx("mt-1 text-xs", session === "evening" ? "text-champagne" : "text-muted")}>
                  04:00 PM – 10:00 PM · {eveningFreeCount} of {floors.length} floors free
                </p>
              </button>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-plum">
              <input
                type="checkbox"
                checked={session === "both"}
                onChange={(e) => {
                  const nextSess: BookingSession = e.target.checked ? "both" : "morning";
                  setSession(nextSess);
                  setSelectedFloorIds((prev) => prev.filter((id) => isFloorAvailable(id, nextSess)));
                }}
                className="h-4 w-4 accent-royal"
              />
              <span>Book Both Morning &amp; Evening Sessions (applies 2× base session floor rate)</span>
            </label>
          </fieldset>

          {/* 5. Hall & Floor Selection (initially shows ONLY + Add Floor, max 3 floors) */}
          <fieldset className="space-y-3 rounded-xl border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-sm font-semibold uppercase tracking-wide text-royal">
              4. Hall &amp; Floor Selection
            </legend>

            {halls.length > 1 && (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Hall</label>
                <select value={hallId} onChange={(e) => setHallId(e.target.value)} className={inputCls}>
                  {halls.map((h) => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2.5">
              {(() => {
                const coupled = floors.filter(isFirstOrSecondFloor);
                const coupledIds = coupled.map((f) => f.id);
                const coupledRate = coupled.reduce((s, f) => s + Number(f.base_rate), 0);
                const primaryCoupledId = coupled[0]?.id ?? "";

                const menuOptions = floors.reduce<
                  { key: string; label: string; ids: string[]; baseRate: number }[]
                >((acc, f) => {
                  if (isFirstOrSecondFloor(f)) {
                    if (f.id === primaryCoupledId) {
                      acc.push({
                        key: primaryCoupledId,
                        label: "1st & 2nd Floor",
                        ids: coupledIds,
                        baseRate: coupledRate,
                      });
                    }
                    return acc;
                  }
                  acc.push({ key: f.id, label: f.name, ids: [f.id], baseRate: Number(f.base_rate) });
                  return acc;
                }, []);

                // Show ONE card for 1st & 2nd Floor instead of two separate cards
                const displayKeys = selectedFloorIds.filter((fid) => {
                  const fObj = floors.find((f) => f.id === fid);
                  if (fObj && isFirstOrSecondFloor(fObj)) {
                    return fid === primaryCoupledId;
                  }
                  return true;
                });

                return displayKeys.map((fid, idx) => {
                  const opt = menuOptions.find((m) => m.key === fid);
                  const avail = opt ? opt.ids.every((id) => isFloorAvailable(id, session)) : isFloorAvailable(fid, session);
                  return (
                    <div key={`${fid}-${idx}`} className="rounded-lg border border-champagne/70 bg-white p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase text-royal">Selected Floor {idx + 1}</span>
                        <div className="flex items-center gap-2">
                          <span className={clsx("rounded-full px-2 py-0.5 text-[10px] font-semibold", avail ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700")}>
                            {avail ? "Available" : "Booked"}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFloorEntry(fid)}
                            aria-label="Remove floor"
                            className="rounded p-1 text-danger hover:bg-danger/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 grid gap-2 sm:grid-cols-3">
                        <select
                          value={fid}
                          onChange={(e) => {
                            const newKey = e.target.value;
                            const oldOpt = menuOptions.find((m) => m.key === fid);
                            const newOpt = menuOptions.find((m) => m.key === newKey);
                            setSelectedFloorIds((prev) => {
                              const withoutOld = prev.filter((id) => !(oldOpt?.ids ?? [fid]).includes(id));
                              return expandCoupledFloorIds([...withoutOld, ...(newOpt?.ids ?? [newKey])], floors);
                            });
                          }}
                          className={`${inputCls} py-1.5 text-xs sm:col-span-2`}
                        >
                          {menuOptions.map((m) => {
                            const takenElsewhere = m.key !== fid && m.ids.some((id) => selectedFloorIds.includes(id));
                            const booked = m.ids.some((id) => !isFloorAvailable(id, session));
                            return (
                              <option key={m.key} value={m.key} disabled={takenElsewhere || booked}>
                                {m.label} — {inr(m.baseRate)}{booked ? " (Booked)" : takenElsewhere ? " (Selected)" : ""}
                              </option>
                            );
                          })}
                        </select>
                        <div className="flex items-center justify-between rounded-lg border border-champagne/50 bg-ivory px-3 py-1.5 text-xs">
                          <span className="text-muted capitalize">{session}</span>
                          <span className="money font-bold text-plum">
                            {inr((opt?.baseRate ?? 0) * totals.sessionMultiplier)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {selectedFloorIds.length < floors.length && (
              <button type="button" onClick={addFloorEntry} className={btn.secondary}>
                <Plus className="h-4 w-4" />
                {selectedFloorIds.length === 0 ? "Add Floor" : "Add Another Floor"}
              </button>
            )}
            <p className="text-[11px] text-muted">
              Note: 1st &amp; 2nd Floor is a combined ₹22,000 menu. Booking all floors grants 2 complimentary rooms.
            </p>
          </fieldset>

          {/* 6. Complimentary Room Allocation (Locked until at least 1 floor is selected) */}
          <fieldset className="space-y-2.5 rounded-xl border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-sm font-semibold uppercase tracking-wide text-royal">
              5. Complimentary Room Allocation
            </legend>
            {selectedFloorIds.length === 0 ? (
              <p className="rounded-lg border border-champagne/60 bg-white px-3 py-2 text-xs text-muted">
                Select at least one floor above to unlock Room Allocation.
              </p>
            ) : (
              <>
                <p className="text-xs text-muted">
                  Event Type: <b className="text-plum">{eventType}</b>
                  {allFloorsSelected && " · All Floors Booked"} → Complimentary Rooms: <b className="text-royal">{complimentaryCount}</b>
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {Array.from({ length: complimentaryCount }, (_, i) => (
                    <div key={i} className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
                      <span className="font-medium text-emerald-900">Room {i + 1} – Complimentary</span>
                      <span className="money font-bold text-emerald-800">₹0</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </fieldset>

          {/* 7. Additional Room Management (Locked until at least 1 floor is selected) */}
          <fieldset className="space-y-3 rounded-xl border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-sm font-semibold uppercase tracking-wide text-royal">
              6. Additional Room Management
            </legend>
            {selectedFloorIds.length === 0 ? (
              <p className="text-xs text-muted">
                Select at least one floor first before adding extra AC / Non-AC rooms.
              </p>
            ) : (
              <>
                {extraRooms.map((row) => {
                  const rate = row.type === "ac" ? roomPricing.ac_room_price : roomPricing.non_ac_room_price;
                  return (
                    <div key={row.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-champagne/60 bg-white p-2.5 text-xs">
                      <select
                        value={row.type}
                        onChange={(e) =>
                          setExtraRooms((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, type: e.target.value as "ac" | "non_ac" } : r)),
                          )
                        }
                        className={`${inputCls} w-auto py-1 text-xs`}
                      >
                        <option value="ac">AC Room ({inr(roomPricing.ac_room_price)}/room)</option>
                        <option value="non_ac">Non-AC Room ({inr(roomPricing.non_ac_room_price)}/room)</option>
                      </select>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setExtraRooms((prev) =>
                              prev.map((r) => (r.id === row.id ? { ...r, qty: Math.max(1, r.qty - 1) } : r)),
                            )
                          }
                          className="rounded border border-champagne p-1 hover:bg-ivory"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-6 text-center font-semibold">{row.qty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setExtraRooms((prev) =>
                              prev.map((r) => (r.id === row.id ? { ...r, qty: r.qty + 1 } : r)),
                            )
                          }
                          className="rounded border border-champagne p-1 hover:bg-ivory"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <span className="money ml-auto font-bold text-plum">{inr(row.qty * rate)}</span>
                      <button
                        type="button"
                        onClick={() => setExtraRooms((prev) => prev.filter((r) => r.id !== row.id))}
                        className="rounded p-1 text-danger hover:bg-danger/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
                <button type="button" onClick={addExtraRoomRow} className={btn.secondary}>
                  <Plus className="h-4 w-4" />Add Extra Room
                </button>
              </>
            )}
          </fieldset>

          {/* 8. Vendor Services (Registered Vendors Only, No Financial Negotiation Here) */}
          <fieldset className="space-y-3 rounded-xl border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-sm font-semibold uppercase tracking-wide text-royal">
              7. Vendor Services
            </legend>
            {selectedVendorIds.length > 0 && (
              <ul className="space-y-2">
                {selectedVendorIds.map((vid) => {
                  const v = vendors.find((x) => x.id === vid);
                  if (!v) return null;
                  return (
                    <li key={vid} className="flex items-center justify-between rounded-lg border border-champagne/60 bg-white px-3 py-2 text-xs">
                      <span>
                        <b className="capitalize text-royal">{v.category.replace("_", " ")}</b> — {v.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedVendorIds((prev) => prev.filter((id) => id !== vid))}
                        className="rounded p-1 text-danger hover:bg-danger/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {showVendorPicker && availableVendorsToAdd.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedVendorIds((prev) => [...prev, e.target.value]);
                    setShowVendorPicker(false);
                  }
                }}
                className={inputCls}
              >
                <option value="" disabled>Select registered vendor…</option>
                {availableVendorsToAdd.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.category.replace("_", " ")} — {v.name}
                  </option>
                ))}
              </select>
            )}

            {vendors.length === 0 ? (
              <p className="text-xs text-muted">No registered vendors yet. Add vendors in Vendor Management first.</p>
            ) : (
              availableVendorsToAdd.length > 0 && (
                <button type="button" onClick={() => setShowVendorPicker(true)} className={btn.secondary}>
                  <Plus className="h-4 w-4" />Add Vendor
                </button>
              )
            )}
          </fieldset>

          {/* 9 & 10. Booking Price Summary & Discount */}
          <fieldset className="space-y-3 rounded-xl border border-champagne bg-white p-4 shadow-xs">
            <legend className="px-1 font-heading text-sm font-semibold uppercase tracking-wide text-royal">
              8. Booking Price Summary &amp; Discount
            </legend>

            <dl className="space-y-2 text-sm">
              {selectedFloorObjects.map((f) => (
                <div key={f.id} className="flex justify-between">
                  <dt className="text-muted">
                    {f.name} ({session === "both" ? "Morning + Evening" : session})
                  </dt>
                  <dd className="money text-plum">{inr(f.base_rate * totals.sessionMultiplier)}</dd>
                </div>
              ))}
              <div className="flex justify-between">
                <dt className="text-muted">Complimentary Rooms ({complimentaryCount})</dt>
                <dd className="money text-emerald-700">₹0</dd>
              </div>
              {acCount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Additional AC Rooms ({acCount} × {inr(roomPricing.ac_room_price)})</dt>
                  <dd className="money text-plum">{inr(acCount * roomPricing.ac_room_price)}</dd>
                </div>
              )}
              {nonAcCount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Additional Non-AC Rooms ({nonAcCount} × {inr(roomPricing.non_ac_room_price)})</dt>
                  <dd className="money text-plum">{inr(nonAcCount * roomPricing.non_ac_room_price)}</dd>
                </div>
              )}

              <div className="grid gap-3 pt-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Other Charges (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={otherCharges}
                    onChange={(e) => setOtherCharges(e.target.value)}
                    className={`${inputCls} py-1.5 text-xs`}
                  />
                </div>
                {isAdmin && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Discount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      max={totals.subtotal}
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(e.target.value)}
                      className={`${inputCls} py-1.5 text-xs`}
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-between border-t border-champagne/40 pt-2">
                <dt className="text-muted">Subtotal</dt>
                <dd className="money font-semibold text-plum">{inr(totals.subtotal)}</dd>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <dt>Discount</dt>
                  <dd className="money">−{inr(totals.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-champagne pt-2 text-base font-bold text-royal">
                <dt>Final Booking Amount</dt>
                <dd className="money">{inr(totals.finalAmount)}</dd>
              </div>
            </dl>
          </fieldset>

          {/* 9. Booking Date & Advance Payment Details */}
          <fieldset className="space-y-3 rounded-xl border border-champagne/60 bg-ivory/40 p-4">
            <legend className="px-1 font-heading text-sm font-semibold uppercase tracking-wide text-royal">
              9. Booking Date &amp; Advance Payment Details
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block whitespace-nowrap text-xs font-medium text-muted">Booking Date *</label>
                <input
                  type="date"
                  required
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className={`${inputCls} h-10`}
                />
              </div>
              <div>
                <label className="mb-1 block whitespace-nowrap text-xs font-medium text-muted">Advance Payment Date</label>
                <input
                  type="date"
                  value={advancePaymentDate}
                  onChange={(e) => setAdvancePaymentDate(e.target.value)}
                  className={`${inputCls} h-10`}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block whitespace-nowrap text-xs font-medium text-muted">Advance Amount (₹)</label>
                <input
                  type="number"
                  min={0}
                  max={totals.finalAmount}
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value)}
                  className={`${inputCls} h-10`}
                />
              </div>
              <div>
                <label className="mb-1 block whitespace-nowrap text-xs font-medium text-muted">Payment Method</label>
                <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className={`${inputCls} h-10`}>
                  {PAYMENT_MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block whitespace-nowrap text-xs font-medium text-muted">Reference / UTR</label>
                <input value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} placeholder="Optional" className={`${inputCls} h-10`} />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-champagne/60 bg-white px-3.5 py-2.5 text-sm">
              <div>
                <span className="text-muted">Outstanding Balance:</span>{" "}
                <b className="money" style={{ color: outstanding > 0 ? "#DC2626" : "#16834A" }}>
                  {inr(outstanding)}
                </b>
              </div>
              <span
                className={clsx(
                  "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                  payStatus === "Fully Paid"
                    ? "bg-emerald-100 text-[#16834A]"
                    : payStatus === "Partially Paid"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-red-100 text-red-700",
                )}
              >
                {payStatus}
              </span>
            </div>

            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Booking notes…" className={inputCls} />
          </fieldset>

          {/* Optional Follow-up Reminder */}
          <div className="rounded-xl border border-champagne/60 bg-ivory/40 p-4">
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
                <input type="date" min={todayYmd} value={reminderDate} onChange={(e) => setReminderDate(e.target.value)} className={inputCls} />
                <input type="time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} className={inputCls} />
                <input
                  value={reminderDesc}
                  onChange={(e) => setReminderDesc(e.target.value)}
                  placeholder="Reminder note"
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
