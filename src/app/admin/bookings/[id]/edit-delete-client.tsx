"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Edit3, Loader2, Trash2, X } from "lucide-react";
import { EVENT_TYPES } from "@/lib/constants";
import { btn, inputCls, inr } from "@/components/ui";
import { calculateBookingTotals, type BookingSession, type FloorConfig, type RoomPricingConfig } from "@/lib/booking-pricing";
import { deleteAdminBookingAction, editAdminBookingAction } from "../actions";

export function BookingEditDeleteClient({
  booking,
  floors,
  roomPricing,
  vendors,
}: {
  booking: {
    id: string;
    booking_no: number;
    customer_id: string;
    customer_name: string;
    customer_phone: string;
    customer_email: string | null;
    event_category: string;
    event_date: string;
    session: BookingSession;
    floor_ids: string[];
    guest_count: number | null;
    ac_rooms: number;
    non_ac_rooms: number;
    other_charges: number;
    discount_amount: number;
    vendor_ids: string[];
    notes: string | null;
  };
  floors: FloorConfig[];
  roomPricing: RoomPricingConfig;
  vendors: { id: string; name: string; category: string }[];
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState(booking.customer_name);
  const [phone, setPhone] = useState(booking.customer_phone);
  const [email, setEmail] = useState(booking.customer_email ?? "");
  const [eventType, setEventType] = useState(booking.event_category);
  const [eventDate, setEventDate] = useState(booking.event_date);
  const [session, setSession] = useState<BookingSession>(booking.session);
  const [floorIds, setFloorIds] = useState<string[]>(booking.floor_ids);
  const [guestCount, setGuestCount] = useState(booking.guest_count ? String(booking.guest_count) : "");
  const [acRooms, setAcRooms] = useState(String(booking.ac_rooms));
  const [nonAcRooms, setNonAcRooms] = useState(String(booking.non_ac_rooms));
  const [otherCharges, setOtherCharges] = useState(String(booking.other_charges));
  const [discountAmount, setDiscountAmount] = useState(String(booking.discount_amount));
  const [vendorIds, setVendorIds] = useState<string[]>(booking.vendor_ids);
  const [notes, setNotes] = useState(booking.notes ?? "");

  const selectedFloorObjs = floorIds.map((id) => floors.find((f) => f.id === id)).filter((f): f is FloorConfig => Boolean(f));
  const totals = calculateBookingTotals({
    selectedFloors: selectedFloorObjs,
    session,
    acRooms: Number(acRooms) || 0,
    nonAcRooms: Number(nonAcRooms) || 0,
    acRoomPrice: roomPricing.ac_room_price,
    nonAcRoomPrice: roomPricing.non_ac_room_price,
    otherCharges: Number(otherCharges) || 0,
    discount: Number(discountAmount) || 0,
  });

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    start(async () => {
      const res = await editAdminBookingAction({
        booking_id: booking.id,
        customer_id: booking.customer_id,
        customer_name: customerName,
        phone,
        email,
        event_type: eventType,
        event_date: eventDate,
        session,
        floor_ids: floorIds,
        guest_count: guestCount ? Number(guestCount) : null,
        ac_rooms: Number(acRooms) || 0,
        non_ac_rooms: Number(nonAcRooms) || 0,
        other_charges: Number(otherCharges) || 0,
        discount_amount: Number(discountAmount) || 0,
        vendor_ids: vendorIds,
        notes,
      });
      if (!res.ok) setErr(res.error ?? "Failed to update booking.");
      else {
        setEditOpen(false);
        router.refresh();
      }
    });
  }

  function handleDelete() {
    setErr(null);
    start(async () => {
      const res = await deleteAdminBookingAction(booking.id);
      if (!res.ok) setErr(res.error ?? "Failed to delete booking.");
      else {
        setDeleteOpen(false);
        router.push("/admin/calendar");
        router.refresh();
      }
    });
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setEditOpen(true)} className={btn.secondary}>
          <Edit3 className="h-4 w-4" />Edit Booking
        </button>
        <button
          type="button"
          onClick={() => setDeleteOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-danger/40 bg-danger/10 px-3.5 py-2 text-sm font-medium text-danger hover:bg-danger/20"
        >
          <Trash2 className="h-4 w-4" />Delete Booking
        </button>
      </div>

      {/* Edit Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-plum/50 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <header className="flex items-center justify-between border-b border-champagne bg-[#302039] px-6 py-4 text-white">
              <h2 className="font-heading text-lg font-semibold !text-white">
                Edit Booking #{String(booking.booking_no).padStart(3, "0")}
              </h2>
              <button onClick={() => setEditOpen(false)} className="rounded p-1 text-white/80 hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </header>

            <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-6 text-sm">
              {err && <p className="rounded bg-danger/10 p-3 text-xs text-danger">{err}</p>}

              <div className="grid gap-3 sm:grid-cols-2">
                <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer Name" className={inputCls} />
                <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className={inputCls} />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className={inputCls} />
                <select value={eventType} onChange={(e) => setEventType(e.target.value)} className={inputCls}>
                  {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
                <input type="date" required value={eventDate} onChange={(e) => setEventDate(e.target.value)} className={inputCls} />
                <select value={session} onChange={(e) => setSession(e.target.value as BookingSession)} className={inputCls}>
                  <option value="morning">Morning Session</option>
                  <option value="evening">Evening Session</option>
                  <option value="both">Morning &amp; Evening Sessions</option>
                </select>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase text-muted">Selected Floors (1–3)</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {floors.map((f) => {
                    const checked = floorIds.includes(f.id);
                    return (
                      <label key={f.id} className="flex cursor-pointer items-center justify-between rounded-lg border border-champagne/60 px-3 py-2 text-xs">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked && floorIds.length < 3) setFloorIds((p) => [...p, f.id]);
                              else if (!e.target.checked) setFloorIds((p) => p.filter((x) => x !== f.id));
                            }}
                          />
                          {f.name}
                        </span>
                        <span className="money text-muted">{inr(f.base_rate)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs text-muted">Guests</label>
                  <input type="number" min={1} value={guestCount} onChange={(e) => setGuestCount(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted">AC Rooms</label>
                  <input type="number" min={0} value={acRooms} onChange={(e) => setAcRooms(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted">Non-AC Rooms</label>
                  <input type="number" min={0} value={nonAcRooms} onChange={(e) => setNonAcRooms(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted">Other (₹)</label>
                  <input type="number" min={0} value={otherCharges} onChange={(e) => setOtherCharges(e.target.value)} className={inputCls} />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-muted">Discount (₹)</label>
                <input type="number" min={0} max={totals.subtotal} value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} className={inputCls} />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase text-muted">Vendors</p>
                <div className="flex flex-wrap gap-2">
                  {vendors.map((v) => {
                    const on = vendorIds.includes(v.id);
                    return (
                      <label key={v.id} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-champagne px-3 py-1 text-xs">
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={(e) =>
                            setVendorIds((p) => (e.target.checked ? [...p, v.id] : p.filter((x) => x !== v.id)))
                          }
                        />
                        {v.name} ({v.category.replace("_", " ")})
                      </label>
                    );
                  })}
                </div>
              </div>

              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className={inputCls} />

              <div className="rounded-lg bg-ivory p-3 text-sm">
                <div className="flex justify-between"><span>Subtotal</span><span className="money">{inr(totals.subtotal)}</span></div>
                <div className="flex justify-between font-bold text-royal"><span>New Final Amount</span><span className="money">{inr(totals.finalAmount)}</span></div>
              </div>

              <div className="flex gap-2">
                <button type="button" onClick={() => setEditOpen(false)} className={`${btn.secondary} flex-1`}>Cancel</button>
                <button disabled={pending} className={`${btn.primary} flex-1`}>
                  {pending && <Loader2 className="h-4 w-4 animate-spin" />} Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-plum/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-danger/40 bg-white p-6 shadow-2xl">
            <h3 className="font-heading text-xl font-semibold text-danger">Delete Booking #{String(booking.booking_no).padStart(3, "0")}?</h3>
            <p className="mt-2 text-sm text-muted">
              This will archive the booking for <b className="text-plum">{booking.customer_name}</b>, remove it from active calendar availability, and release its floor &amp; session slots. Historical payment and receipt records will be preserved for audit.
            </p>
            {err && <p className="mt-3 rounded bg-danger/10 p-2 text-xs text-danger">{err}</p>}
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={() => setDeleteOpen(false)} className={`${btn.secondary} flex-1`}>Cancel</button>
              <button
                type="button"
                disabled={pending}
                onClick={handleDelete}
                className="flex-1 rounded-lg bg-danger px-4 py-2 text-sm font-semibold text-white hover:bg-danger/90 disabled:opacity-60"
              >
                {pending ? "Deleting…" : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
