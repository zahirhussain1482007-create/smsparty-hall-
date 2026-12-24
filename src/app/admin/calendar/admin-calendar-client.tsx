"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { clsx } from "clsx";
import { btn, fmtDate, inputCls, inr } from "@/components/ui";

export type AdminBookingItem = {
  id: string;
  booking_no: number;
  hall_id: string;
  hall_name: string;
  customer_name: string;
  customer_phone: string;
  event_category: string;
  start_at: string;
  end_at: string;
  status: string;
  notes: string | null;
  total_amount: number;
  pending_balance: number;
  vendors: string[];
};

const TIME_SLOTS = [
  { label: "Morning (08:00 – 14:00)", start: "08:00", end: "14:00" },
  { label: "Evening (16:00 – 22:00)", start: "16:00", end: "22:00" },
  { label: "Full Day (09:00 – 22:00)", start: "09:00", end: "22:00" },
];

export function AdminCalendarClient({
  halls,
  bookings,
}: {
  halls: { id: string; name: string; capacity: number | null }[];
  bookings: AdminBookingItem[];
}) {
  const [view, setView] = useState<"month" | "week" | "day">("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [hallFilter, setHallFilter] = useState("");
  const [selectedBooking, setSelectedBooking] = useState<AdminBookingItem | null>(null);

  const visibleHalls = useMemo(
    () => (hallFilter ? halls.filter((h) => h.id === hallFilter) : halls),
    [halls, hallFilter],
  );

  const ymd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const monthDays = useMemo(() => {
    const first = new Date(year, month, 1);
    const offset = first.getDay();
    const days = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = Array.from({ length: offset }, () => null);
    for (let i = 1; i <= days; i++) cells.push(new Date(year, month, i));
    return cells;
  }, [year, month]);

  const weekDays = useMemo(() => {
    const start = new Date(cursor);
    start.setDate(cursor.getDate() - cursor.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursor]);

  function bookingColor(b: AdminBookingItem) {
    if (b.notes?.includes("[Special Event") || b.status === "completed") {
      return "bg-royal text-white border-royal-900";
    }
    return "bg-red-600 text-white border-red-700";
  }

  function slotBooking(hallId: string, isoDate: string, startT: string, endT: string) {
    const sMs = new Date(`${isoDate}T${startT}`).getTime();
    const eMs = new Date(`${isoDate}T${endT}`).getTime();
    return bookings.find(
      (x) =>
        x.hall_id === hallId &&
        x.start_at.slice(0, 10) === isoDate &&
        new Date(x.start_at).getTime() < eMs &&
        new Date(x.end_at).getTime() > sMs,
    );
  }

  const shift = (dir: -1 | 1) => {
    const next = new Date(cursor);
    if (view === "month") next.setMonth(next.getMonth() + dir);
    else if (view === "week") next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setCursor(next);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Confirmed Booking Calendar</h1>
        <p className="text-sm text-muted">
          Read-only availability across all halls. Click any booked slot to inspect details.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-champagne/60 bg-white p-3">
        <div className="flex items-center gap-2">
          <button onClick={() => shift(-1)} className={btn.secondary} aria-label="Previous">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[160px] text-center font-heading text-lg font-semibold">
            {cursor.toLocaleDateString("en-IN", { month: "long", year: "numeric", ...(view === "day" ? { day: "numeric" } : {}) })}
          </span>
          <button onClick={() => shift(1)} className={btn.secondary} aria-label="Next">
            <ChevronRight className="h-4 w-4" />
          </button>
          <button onClick={() => setCursor(new Date())} className={btn.secondary}>Today</button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select value={hallFilter} onChange={(e) => setHallFilter(e.target.value)} className={`${inputCls} w-auto`} aria-label="Filter hall">
            <option value="">All Halls ({halls.length})</option>
            {halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
          <div className="flex rounded-md border border-plum/15 bg-ivory p-0.5 text-xs font-medium">
            {(["month", "week", "day"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={clsx("rounded px-3 py-1.5 capitalize", view === v ? "bg-royal text-white" : "text-plum hover:bg-white")}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Legend — ONLY Available, Confirmed Booking, Special Event / Reserved */}
      <div className="flex flex-wrap gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-500" />Available</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-red-600" />Confirmed Booking</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-royal" />Special Event / Reserved</span>
      </div>

      {/* MONTHLY VIEW */}
      {view === "month" && (
        <div className="overflow-hidden rounded-lg border border-champagne/60 bg-white">
          <div className="grid grid-cols-7 border-b border-champagne/40 bg-ivory text-center text-xs font-medium text-muted">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {monthDays.map((d, idx) => {
              if (!d) return <div key={`empty-${idx}`} className="min-h-[104px] border-b border-r border-champagne/30 bg-ivory/40" />;
              const iso = ymd(d);
              const dayBookings = bookings.filter((b) => b.start_at.slice(0, 10) === iso && (!hallFilter || b.hall_id === hallFilter));
              const busyHalls = new Set(dayBookings.map((b) => b.hall_id));
              const freeCount = visibleHalls.length - busyHalls.size;

              return (
                <div key={iso} className="flex min-h-[104px] flex-col border-b border-r border-champagne/30 p-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-plum">{d.getDate()}</span>
                    {freeCount > 0 ? (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                        {freeCount} free
                      </span>
                    ) : (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700">Full</span>
                    )}
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {dayBookings.slice(0, 3).map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBooking(b)}
                        className={clsx("block w-full truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-medium", bookingColor(b))}
                      >
                        {b.hall_name}: {b.customer_name}
                      </button>
                    ))}
                    {dayBookings.length > 3 && (
                      <span className="block text-[10px] text-muted">+{dayBookings.length - 3} more</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEKLY VIEW */}
      {view === "week" && (
        <div className="space-y-4">
          {visibleHalls.map((hall) => (
            <div key={hall.id} className="overflow-hidden rounded-lg border border-champagne/60 bg-white">
              <div className="border-b border-champagne/40 bg-ivory px-4 py-2.5 font-heading text-base font-semibold text-royal">
                {hall.name} {hall.capacity ? <span className="text-xs font-normal text-muted">({hall.capacity} guests)</span> : null}
              </div>
              <div className="grid grid-cols-1 divide-y divide-champagne/30 sm:grid-cols-7 sm:divide-x sm:divide-y-0">
                {weekDays.map((d) => {
                  const iso = ymd(d);
                  return (
                    <div key={iso} className="space-y-1.5 p-2.5">
                      <p className="text-xs font-semibold text-plum">
                        {d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
                      </p>
                      {TIME_SLOTS.slice(0, 2).map((slot) => {
                        const booking = slotBooking(hall.id, iso, slot.start, slot.end);
                        if (booking) {
                          return (
                            <button
                              key={slot.label}
                              type="button"
                              onClick={() => setSelectedBooking(booking)}
                              className={clsx("w-full rounded border p-1.5 text-left text-[11px]", bookingColor(booking))}
                            >
                              <p className="truncate font-medium">{booking.customer_name}</p>
                              <p className="opacity-80">{slot.start}–{slot.end}</p>
                            </button>
                          );
                        }
                        return (
                          <div key={slot.label} className="rounded border border-emerald-200 bg-emerald-50 p-1.5 text-[11px] text-emerald-800">
                            Available ({slot.start}–{slot.end})
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* DAILY VIEW */}
      {view === "day" && (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleHalls.map((hall) => {
            const iso = ymd(cursor);
            return (
              <div key={hall.id} className="rounded-lg border border-champagne/60 bg-white p-5">
                <h3 className="font-heading text-lg font-semibold text-royal">{hall.name}</h3>
                <p className="mb-4 text-xs text-muted">{fmtDate(iso)}</p>
                <div className="space-y-2.5">
                  {TIME_SLOTS.map((slot) => {
                    const booking = slotBooking(hall.id, iso, slot.start, slot.end);
                    if (booking) {
                      return (
                        <button
                          key={slot.label}
                          type="button"
                          onClick={() => setSelectedBooking(booking)}
                          className={clsx("flex w-full items-center justify-between rounded-md border p-3 text-left text-sm", bookingColor(booking))}
                        >
                          <div>
                            <p className="font-medium">#{booking.booking_no} · {booking.customer_name} ({booking.event_category})</p>
                            <p className="text-xs opacity-80">{slot.label}</p>
                          </div>
                          <span className="text-xs capitalize">{booking.status}</span>
                        </button>
                      );
                    }
                    return (
                      <div key={slot.label} className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                        <span>{slot.label}</span>
                        <span className="text-xs font-medium">Available</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Booking Detail Modal */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-plum/50 p-4">
          <div className="w-full max-w-md rounded-lg border border-champagne bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-champagne/40 pb-3">
              <div>
                <p className="text-xs uppercase text-muted">Booking #{selectedBooking.booking_no}</p>
                <h3 className="font-heading text-xl font-semibold text-royal">{selectedBooking.customer_name}</h3>
              </div>
              <button onClick={() => setSelectedBooking(null)} className="rounded p-1 text-muted hover:bg-ivory">
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Phone</dt><dd>{selectedBooking.customer_phone}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Hall</dt><dd>{selectedBooking.hall_name}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Event</dt><dd>{selectedBooking.event_category}</dd></div>
              <div className="flex justify-between">
                <dt className="text-muted">Date & Time</dt>
                <dd>
                  {fmtDate(selectedBooking.start_at)} ·{" "}
                  {new Date(selectedBooking.start_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}–
                  {new Date(selectedBooking.end_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </dd>
              </div>
              <div className="flex justify-between"><dt className="text-muted">Agreed Amount</dt><dd className="money">{inr(selectedBooking.total_amount)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Remaining Balance</dt><dd className="money text-royal">{inr(selectedBooking.pending_balance)}</dd></div>
              {selectedBooking.vendors.length > 0 && (
                <div className="border-t border-champagne/40 pt-2">
                  <dt className="text-xs uppercase text-muted">Assigned Vendors</dt>
                  <dd className="mt-1 text-xs">{selectedBooking.vendors.join(", ")}</dd>
                </div>
              )}
            </dl>
            <div className="mt-5 flex flex-wrap gap-2">
              {selectedBooking.pending_balance > 0 && (
                <Link href={`/admin/payments?booking=${selectedBooking.id}`} className={btn.primary}>
                  Record Payment
                </Link>
              )}
              <Link href={`/admin/bookings/${selectedBooking.id}`} className={btn.secondary}>
                Full Details
              </Link>
              <button onClick={() => setSelectedBooking(null)} className={`${btn.secondary} ml-auto`}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
