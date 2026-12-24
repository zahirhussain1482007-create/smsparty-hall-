"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { clsx } from "clsx";
import { btn, fmtDate, inputCls, inr } from "@/components/ui";
import { confirmStaffBooking, releaseStaffHold } from "./actions";
import { BookingDrawer, type BookingConfirmedInfo, type StaffHall, type StaffVendor } from "./booking-drawer";

export type StaffBookingItem = {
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

export type StaffHoldItem = {
  id: string;
  hall_id: string;
  hall_name: string;
  customer_name: string | null;
  start_at: string;
  end_at: string;
  expires_at: string;
};

const TIME_SLOTS = [
  { label: "Morning (08:00 – 14:00)", start: "08:00", end: "14:00" },
  { label: "Evening (16:00 – 22:00)", start: "16:00", end: "22:00" },
  { label: "Full Day (09:00 – 22:00)", start: "09:00", end: "22:00" },
];

export function StaffCalendarClient({
  halls,
  vendors,
  bookings,
  holds,
}: {
  halls: StaffHall[];
  vendors: StaffVendor[];
  bookings: StaffBookingItem[];
  holds: StaffHoldItem[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isAdmin = pathname.startsWith("/admin");
  const paymentsPath = isAdmin ? "/admin/payments" : "/staff/payments";
  const [view, setView] = useState<"month" | "week" | "day">("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [hallFilter, setHallFilter] = useState("");
  const [pending, start] = useTransition();

  // Click-to-book drawer + GPay confirmation + Calendar highlight state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmedModal, setConfirmedModal] = useState<BookingConfirmedInfo | null>(null);
  const [highlightedDate, setHighlightedDate] = useState<string | null>(null);
  const [highlightedBookingId, setHighlightedBookingId] = useState<string | null>(null);
  const [drawerInit, setDrawerInit] = useState({
    date: new Date().toISOString().slice(0, 10),
    hallId: halls[0]?.id ?? "",
    start: "09:00",
    end: "22:00",
  });

  // Selected booked slot / hold detail modal
  const [selectedBooking, setSelectedBooking] = useState<StaffBookingItem | null>(null);
  const [detailErr, setDetailErr] = useState<string | null>(null);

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

  function openBookDrawer(date: string, hallId?: string, startT = "09:00", endT = "22:00") {
    setDrawerInit({ date, hallId: hallId || halls[0]?.id || "", start: startT, end: endT });
    setDrawerOpen(true);
  }

  function bookingColor(b: StaffBookingItem) {
    if (b.notes?.includes("[Special Event") || b.status === "completed") {
      return "bg-royal text-white border-royal-900";
    }
    if (b.status === "confirmed") {
      return "bg-red-600 text-white border-red-700";
    }
    return "bg-amber-300/80 text-amber-950 border-amber-400";
  }

  function slotBusy(hallId: string, isoDate: string, startT: string, endT: string) {
    const sMs = new Date(`${isoDate}T${startT}`).getTime();
    const eMs = new Date(`${isoDate}T${endT}`).getTime();
    const b = bookings.find(
      (x) =>
        x.hall_id === hallId &&
        x.start_at.slice(0, 10) === isoDate &&
        new Date(x.start_at).getTime() < eMs &&
        new Date(x.end_at).getTime() > sMs,
    );
    const h = holds.find(
      (x) =>
        x.hall_id === hallId &&
        x.start_at.slice(0, 10) === isoDate &&
        new Date(x.start_at).getTime() < eMs &&
        new Date(x.end_at).getTime() > sMs,
    );
    return { booking: b, hold: h };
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Booking Calendar</h1>
          <p className="text-sm text-muted">Click any available date or time slot to create a booking.</p>
        </div>
        <button onClick={() => openBookDrawer(ymd(cursor))} className={btn.primary}>
          <Plus className="h-4 w-4" />New Booking
        </button>
      </div>

      {/* Controls & Color Legend */}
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

      <div className="flex flex-wrap gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-500" />Available</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-red-600" />Confirmed Booking</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-amber-400" />Enquiry / Temporary Hold</span>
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
              if (!d) return <div key={`empty-${idx}`} className="min-h-[110px] border-b border-r border-champagne/30 bg-ivory/40" />;
              const iso = ymd(d);
              const dayBookings = bookings.filter((b) => b.start_at.slice(0, 10) === iso && (!hallFilter || b.hall_id === hallFilter));
              const dayHolds = holds.filter((h) => h.start_at.slice(0, 10) === iso && (!hallFilter || h.hall_id === hallFilter));
              const busyHalls = new Set([...dayBookings.map((b) => b.hall_id), ...dayHolds.map((h) => h.hall_id)]);
              const freeHall = visibleHalls.find((h) => !busyHalls.has(h.id));

              const isHighlighted = highlightedDate === iso;

              return (
                <div
                  key={iso}
                  onClick={() => openBookDrawer(iso, freeHall?.id ?? visibleHalls[0]?.id)}
                  className={clsx(
                    "flex min-h-[110px] cursor-pointer flex-col border-b border-r border-champagne/30 p-1.5 transition-colors hover:bg-emerald-50/40",
                    isHighlighted && "bg-emerald-50/60 ring-2 ring-inset ring-emerald-500",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-plum">{d.getDate()}</span>
                    {freeHall ? (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                        {visibleHalls.length - busyHalls.size} free
                      </span>
                    ) : (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700">Full</span>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-1">
                    {dayBookings.slice(0, 3).map((b) => {
                      const isNew = highlightedBookingId === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailErr(null);
                            setSelectedBooking(b);
                          }}
                          className={clsx(
                            "flex w-full items-center gap-1 truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-medium",
                            bookingColor(b),
                            isNew && "ring-2 ring-emerald-400",
                          )}
                        >
                          {b.status === "confirmed" && (
                            <Check className="h-3 w-3 shrink-0 rounded-full bg-emerald-500 p-0.5 text-white" />
                          )}
                          <span className="truncate">{b.hall_name}: {b.customer_name}</span>
                          {isNew && (
                            <span className="ml-auto shrink-0 rounded bg-emerald-500 px-1 text-[9px] text-white">
                              Confirmed
                            </span>
                          )}
                        </button>
                      );
                    })}
                    {dayHolds.slice(0, 2).map((h) => (
                      <div key={h.id} className="flex items-center justify-between truncate rounded border border-amber-400 bg-amber-200/70 px-1.5 py-0.5 text-[10px] text-amber-950">
                        <span className="truncate">Hold: {h.hall_name}</span>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); start(() => releaseStaffHold(h.id)); }}
                          className="ml-1 underline"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEKLY VIEW — independent per-hall slots */}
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
                    <div key={iso} className="p-2.5 space-y-1.5">
                      <p className="text-xs font-semibold text-plum">
                        {d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
                      </p>
                      {TIME_SLOTS.slice(0, 2).map((slot) => {
                        const { booking, hold } = slotBusy(hall.id, iso, slot.start, slot.end);
                        if (booking) {
                          return (
                            <button
                              key={slot.label}
                              type="button"
                              onClick={() => { setDetailErr(null); setSelectedBooking(booking); }}
                              className={clsx("w-full rounded border p-1.5 text-left text-[11px]", bookingColor(booking))}
                            >
                              <p className="font-medium truncate">{booking.customer_name}</p>
                              <p className="opacity-80">{slot.start}–{slot.end}</p>
                            </button>
                          );
                        }
                        if (hold) {
                          return (
                            <div key={slot.label} className="rounded border border-amber-400 bg-amber-200/70 p-1.5 text-[11px] text-amber-950">
                              <p className="font-medium">Hold ({slot.start}–{slot.end})</p>
                            </div>
                          );
                        }
                        return (
                          <button
                            key={slot.label}
                            type="button"
                            onClick={() => openBookDrawer(iso, hall.id, slot.start, slot.end)}
                            className="w-full rounded border border-emerald-200 bg-emerald-50 p-1.5 text-left text-[11px] text-emerald-800 hover:bg-emerald-100"
                          >
                            + Free ({slot.start}–{slot.end})
                          </button>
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

      {/* DAILY VIEW — independent hall-by-hall time slots */}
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
                    const { booking, hold } = slotBusy(hall.id, iso, slot.start, slot.end);
                    if (booking) {
                      return (
                        <button
                          key={slot.label}
                          type="button"
                          onClick={() => { setDetailErr(null); setSelectedBooking(booking); }}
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
                    if (hold) {
                      return (
                        <div key={slot.label} className="flex items-center justify-between rounded-md border border-amber-400 bg-amber-100 p-3 text-sm text-amber-950">
                          <span>Temporary Hold · {slot.label}</span>
                          <button onClick={() => start(() => releaseStaffHold(hold.id))} className="text-xs underline">Release</button>
                        </div>
                      );
                    }
                    return (
                      <button
                        key={slot.label}
                        type="button"
                        onClick={() => openBookDrawer(iso, hall.id, slot.start, slot.end)}
                        className="flex w-full items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 p-3 text-left text-sm text-emerald-900 hover:bg-emerald-100"
                      >
                        <span>{slot.label}</span>
                        <span className="text-xs font-semibold">+ Book Slot</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Booked Slot Detail Modal */}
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
            {detailErr && <p className="mt-3 rounded bg-danger/10 p-2 text-xs text-danger">{detailErr}</p>}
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
              <div className="flex justify-between"><dt className="text-muted">Status</dt><dd className="capitalize font-medium">{selectedBooking.status}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Agreed Amount</dt><dd className="money">{inr(selectedBooking.total_amount)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Remaining Balance</dt><dd className="money text-royal">{inr(selectedBooking.pending_balance)}</dd></div>
              {selectedBooking.vendors.length > 0 && (
                <div className="pt-2 border-t border-champagne/40">
                  <dt className="text-xs uppercase text-muted">Assigned Vendors</dt>
                  <dd className="mt-1 text-xs">{selectedBooking.vendors.join(", ")}</dd>
                </div>
              )}
            </dl>
            <div className="mt-5 flex flex-wrap gap-2">
              {selectedBooking.status === "provisional" && (
                <button
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const res = await confirmStaffBooking(selectedBooking.id);
                      if (!res.ok) setDetailErr(res.error ?? "Failed to confirm");
                      else setSelectedBooking(null);
                    })
                  }
                  className={btn.primary}
                >
                  Confirm Booking
                </button>
              )}
              {selectedBooking.pending_balance > 0 && (
                <Link href={`${paymentsPath}?booking=${selectedBooking.id}`} className={btn.royal}>
                  Record Payment
                </Link>
              )}
              <button onClick={() => setSelectedBooking(null)} className={`${btn.secondary} ml-auto`}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Click-to-Book Side Drawer */}
      <BookingDrawer
        key={`${drawerInit.date}-${drawerInit.hallId}-${drawerInit.start}-${drawerOpen}`}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onConfirmed={(info) => {
          setDrawerOpen(false);
          setHighlightedDate(info.eventDate);
          if (info.bookingId) setHighlightedBookingId(info.bookingId);
          setConfirmedModal(info);
          router.refresh();
        }}
        halls={halls}
        vendors={vendors}
        initialDate={drawerInit.date}
        initialHallId={drawerInit.hallId}
        initialStart={drawerInit.start}
        initialEnd={drawerInit.end}
      />

      {/* GPay-Style Booking Confirmation Modal */}
      {confirmedModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-plum/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-champagne bg-white p-8 text-center shadow-2xl">
            <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
              <span className="animate-gpay-ripple absolute inset-0 rounded-full bg-emerald-400/50" />
              <span className="animate-gpay-pop relative grid h-20 w-20 place-items-center rounded-full bg-[#16A34A] shadow-md">
                <svg viewBox="0 0 36 36" className="h-10 w-10" fill="none" aria-hidden>
                  <path
                    d="M8 18.5L15 25.5L28 11.5"
                    stroke="#FFFFFF"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-gpay-tick"
                  />
                </svg>
              </span>
            </div>

            <h2 className="mt-5 font-heading text-2xl font-semibold text-plum">
              Booking Confirmed Successfully!
            </h2>
            <p className="mt-1 text-xs text-muted">Saved to S.M.S Party Hall database and synchronized.</p>

            <dl className="mt-5 space-y-2 rounded-xl border border-champagne/60 bg-ivory p-4 text-left text-sm">
              {confirmedModal.bookingNo != null && (
                <div className="flex justify-between">
                  <dt className="text-muted">Booking ID</dt>
                  <dd className="font-semibold text-plum">#{String(confirmedModal.bookingNo).padStart(3, "0")}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-muted">Customer Name</dt>
                <dd className="font-medium text-plum">{confirmedModal.customerName}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Event Date</dt>
                <dd className="font-medium text-plum">{fmtDate(confirmedModal.eventDate)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Hall</dt>
                <dd className="font-medium text-plum">{confirmedModal.hallName}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Status</dt>
                <dd>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                    {confirmedModal.status}
                  </span>
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap gap-3">
              {confirmedModal.bookingId && isAdmin ? (
                <Link
                  href={`/admin/bookings/${confirmedModal.bookingId}`}
                  className={`${btn.secondary} flex-1`}
                >
                  View Booking
                </Link>
              ) : confirmedModal.bookingId ? (
                <button
                  type="button"
                  onClick={() => {
                    const found = bookings.find((b) => b.id === confirmedModal.bookingId);
                    setConfirmedModal(null);
                    if (found) setSelectedBooking(found);
                  }}
                  className={`${btn.secondary} flex-1`}
                >
                  View Booking
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setConfirmedModal(null);
                  router.refresh();
                }}
                className={`${btn.primary} flex-1`}
              >
                Back to Calendar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
