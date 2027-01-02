"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Ban, Check, ChevronLeft, ChevronRight, Clock, Edit3, ExternalLink, Plus, X } from "lucide-react";
import { clsx } from "clsx";
import { btn, fmtDate, inputCls, inr } from "@/components/ui";
import { BookingCancellationModal } from "@/components/booking-cancellation-modal";
import { BookingDrawer, type BookedFloorSlot, type BookingConfirmedInfo, type StaffHall, type StaffVendor } from "@/app/staff/booking-drawer";
import type { FloorConfig, RoomPricingConfig } from "@/lib/booking-pricing";

export type GlassBookingItem = {
  id: string;
  booking_no: number;
  txn_id: string;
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
  total_paid: number;
  pending_balance: number;
  payment_status: "Pending" | "Fully Paid" | "Overpaid";
  vendors: string[];
  vendor_links?: { id: string; name: string }[];
  cancellation_date?: string | null;
  cancellation_reason?: string | null;
  refund_amount?: number | null;
  non_refundable_amount?: number | null;
  refund_status?: string | null;
};

const TIME_SLOTS = [
  { label: "Morning (08:00 – 14:00)", start: "08:00", end: "14:00" },
  { label: "Evening (16:00 – 22:00)", start: "16:00", end: "22:00" },
  { label: "Full Day (09:00 – 22:00)", start: "09:00", end: "22:00" },
];

export function GlassCalendarClient({
  halls,
  floors,
  roomPricing,
  bookedFloorSlots,
  vendors,
  bookings,
  isAdmin = true,
}: {
  halls: StaffHall[];
  floors: FloorConfig[];
  roomPricing: RoomPricingConfig;
  bookedFloorSlots: BookedFloorSlot[];
  vendors: StaffVendor[];
  bookings: GlassBookingItem[];
  isAdmin?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const isStaffPortal = pathname.startsWith("/staff");
  const paymentsPath = isStaffPortal ? "/staff/payments" : "/admin/payments";
  const [view, setView] = useState<"month" | "week" | "day">("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [hallFilter, setHallFilter] = useState("");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerInit, setDrawerInit] = useState({
    date: new Date().toISOString().slice(0, 10),
    hallId: halls[0]?.id ?? "",
    start: "09:00",
    end: "22:00",
  });

  const [selectedBooking, setSelectedBooking] = useState<GlassBookingItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<GlassBookingItem | null>(null);
  const [confirmedModal, setConfirmedModal] = useState<BookingConfirmedInfo | null>(null);
  const [highlightedDate, setHighlightedDate] = useState<string | null>(null);
  const [highlightedBookingId, setHighlightedBookingId] = useState<string | null>(null);

  const visibleHalls = useMemo(
    () => (hallFilter ? halls.filter((h) => h.id === hallFilter) : halls),
    [halls, hallFilter],
  );

  const ymd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const todayYmd = ymd(new Date());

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
    if (date < todayYmd) return;
    setSelectedDate(date);
    setDrawerInit({ date, hallId: hallId || visibleHalls[0]?.id || "", start: startT, end: endT });
    setDrawerOpen(true);
  }

  function slotBooking(hallId: string, isoDate: string, startT: string, endT: string) {
    const sMs = new Date(`${isoDate}T${startT}`).getTime();
    const eMs = new Date(`${isoDate}T${endT}`).getTime();
    return bookings.find(
      (x) =>
        x.status !== "cancelled" &&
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

  const selectedDayBookings = useMemo(
    () => bookings.filter((b) => b.start_at.slice(0, 10) === selectedDate && (!hallFilter || b.hall_id === hallFilter)),
    [bookings, selectedDate, hallFilter],
  );

  return (
    <div className="space-y-5">
      {/* Floating Glass Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-champagne/60 bg-white/85 px-4 py-3 shadow-[0_4px_20px_-4px_rgba(48,32,57,0.08)] backdrop-blur-md">
        <div className="flex items-center gap-2">
          <button
            onClick={() => shift(-1)}
            aria-label="Previous"
            className="rounded-lg border border-champagne/60 bg-white/90 p-2 text-plum shadow-xs transition-all hover:-translate-y-0.5 hover:border-[#D6B875] active:translate-y-0"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[165px] text-center font-heading text-lg font-semibold text-plum">
            {cursor.toLocaleDateString("en-IN", { month: "long", year: "numeric", ...(view === "day" ? { day: "numeric" } : {}) })}
          </span>
          <button
            onClick={() => shift(1)}
            aria-label="Next"
            className="rounded-lg border border-champagne/60 bg-white/90 p-2 text-plum shadow-xs transition-all hover:-translate-y-0.5 hover:border-[#D6B875] active:translate-y-0"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            onClick={() => {
              const t = new Date();
              setCursor(t);
              setSelectedDate(ymd(t));
            }}
            className="rounded-lg border border-champagne/60 bg-white/90 px-3 py-1.5 text-xs font-medium text-plum shadow-xs transition-all hover:-translate-y-0.5 hover:border-[#D6B875] active:translate-y-0"
          >
            Today
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={hallFilter}
            onChange={(e) => setHallFilter(e.target.value)}
            aria-label="Select hall"
            className={`${inputCls} w-auto bg-white/90 shadow-xs`}
          >
            <option value="">All Halls ({halls.length})</option>
            {halls.map((h) => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
          </select>

          <div className="flex rounded-lg border border-champagne/60 bg-ivory/80 p-0.5 text-xs font-medium">
            {(["month", "week", "day"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={clsx(
                  "rounded-md px-3.5 py-1.5 capitalize transition-all",
                  view === v
                    ? "border border-[#D6B875]/70 bg-[#302039] text-white shadow-xs"
                    : "text-plum hover:bg-white/70",
                )}
              >
                {v}
              </button>
            ))}
          </div>

          <button
            onClick={() => openBookDrawer(selectedDate)}
            className={`${btn.primary} shadow-xs transition-transform active:scale-[0.98]`}
          >
            <Plus className="h-4 w-4" />New Booking
          </button>
        </div>
      </div>

      {/* Availability Legend (NO Provisional Hold) */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-medium text-emerald-800">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />Available
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-champagne/60 bg-[#302039] px-3 py-1 font-medium text-white">
          <Check className="h-3 w-3 text-emerald-400" />Confirmed Booking
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#50365F]/40 bg-[#50365F] px-3 py-1 font-medium text-white">
          <span className="h-2 w-2 rounded-full bg-[#D6B875]" />Special Event / Reserved
        </span>
      </div>

      {/* MONTHLY 7-COLUMN 3D GLASS GRID */}
      {view === "month" && (
        <div className="rounded-2xl border border-champagne/60 bg-white/70 p-3 shadow-[0_8px_30px_-8px_rgba(48,32,57,0.1)] backdrop-blur-md">
          <div className="mb-2 grid grid-cols-7 text-center text-xs font-semibold uppercase tracking-wider text-plum/80">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-2">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {monthDays.map((d, idx) => {
              if (!d) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[120px] rounded-xl border border-champagne/20 bg-ivory/40"
                  />
                );
              }
              const iso = ymd(d);
              const dayBookings = bookings.filter(
                (b) => b.start_at.slice(0, 10) === iso && (!hallFilter || b.hall_id === hallFilter),
              );
              const busyHallIds = new Set(dayBookings.filter((b) => b.status !== "cancelled").map((b) => b.hall_id));
              const freeCount = Math.max(visibleHalls.length - busyHallIds.size, 0);
              const freeHall = visibleHalls.find((h) => !busyHallIds.has(h.id));
              const isSelected = selectedDate === iso;
              const isHighlighted = highlightedDate === iso;
              const isPast = iso < todayYmd;

              return (
                <div
                  key={iso}
                  onClick={() => {
                    if (isPast) {
                      setSelectedDate(iso);
                    } else {
                      openBookDrawer(iso, freeHall?.id ?? visibleHalls[0]?.id);
                    }
                  }}
                  className={clsx(
                    "group flex min-h-[120px] flex-col rounded-xl border p-2 shadow-[0_2px_8px_-2px_rgba(48,32,57,0.06)] backdrop-blur-sm transition-all duration-150",
                    isPast
                      ? "cursor-default border-champagne/25 bg-ivory/60 opacity-75"
                      : "cursor-pointer bg-white/85 hover:-translate-y-0.5 hover:border-[#D6B875] hover:shadow-md",
                    isHighlighted
                      ? "border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/70"
                      : isSelected
                        ? "border-[#D6B875] ring-2 ring-[#D6B875]/60"
                        : "",
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-plum">{d.getDate()}</span>
                    {isPast ? (
                      <span className="rounded-full bg-plum/10 px-2 py-0.5 text-[10px] font-medium text-muted">
                        Past
                      </span>
                    ) : freeCount > 0 ? (
                      <span className="rounded-full bg-emerald-100/90 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        {freeCount} {freeCount === 1 ? "Slot" : "Slots"}
                      </span>
                    ) : (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                        Full
                      </span>
                    )}
                  </div>

                  {/* Compact Premium Plum / Red Cancelled Booking Cards */}
                  <div className="mt-2 space-y-1.5">
                    {dayBookings.slice(0, 2).map((b) => {
                      const isCancelled = b.status === "cancelled";
                      const isSpecial = !isCancelled && (b.notes?.includes("[Special Event") || b.status === "completed");
                      const isNew = highlightedBookingId === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDate(iso);
                            setSelectedBooking(b);
                          }}
                          className={clsx(
                            "w-full rounded-lg border px-2 py-1.5 text-left text-white shadow-xs transition-transform hover:scale-[1.01]",
                            isCancelled
                              ? "border-red-300/50 bg-red-700"
                              : isSpecial
                                ? "border-white/15 bg-[#50365F]"
                                : "border-white/15 bg-[#302039]",
                            isNew && "ring-2 ring-emerald-400",
                          )}
                        >
                          <div className="flex items-center gap-1">
                            {isCancelled ? (
                              <span className="grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full bg-white/20">
                                <Ban className="h-2.5 w-2.5 text-white" strokeWidth={2.5} />
                              </span>
                            ) : (
                              <span className="grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full bg-emerald-500">
                                <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
                              </span>
                            )}
                            <span className="truncate text-[11px] font-semibold">{b.customer_name}</span>
                          </div>
                          <p className={clsx("mt-0.5 truncate text-[10px]", isCancelled ? "text-red-100" : "text-champagne")}>
                            {isCancelled ? "Cancelled" : b.event_category} ·{" "}
                            {new Date(b.start_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                          </p>
                        </button>
                      );
                    })}
                    {dayBookings.length > 2 && (
                      <span className="block text-center text-[10px] font-medium text-muted">
                        +{dayBookings.length - 2} more
                      </span>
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
            <div
              key={hall.id}
              className="overflow-hidden rounded-xl border border-champagne/60 bg-white/85 shadow-sm backdrop-blur-md"
            >
              <div className="border-b border-champagne/40 bg-[#302039] px-4 py-2.5 font-heading text-base font-semibold text-champagne">
                {hall.name} {hall.capacity ? <span className="text-xs font-normal text-white/75">({hall.capacity} guests)</span> : null}
              </div>
              <div className="grid grid-cols-1 divide-y divide-champagne/30 sm:grid-cols-7 sm:divide-x sm:divide-y-0">
                {weekDays.map((d) => {
                  const iso = ymd(d);
                  return (
                    <div key={iso} className="space-y-2 p-2.5">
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
                              className="w-full rounded-lg bg-[#302039] p-2 text-left text-[11px] text-white shadow-xs transition-transform hover:scale-[1.01]"
                            >
                              <div className="flex items-center gap-1">
                                <Check className="h-3 w-3 shrink-0 rounded-full bg-emerald-500 p-0.5 text-white" />
                                <span className="truncate font-semibold">{booking.customer_name}</span>
                              </div>
                              <p className="mt-0.5 text-champagne">{slot.start}–{slot.end}</p>
                            </button>
                          );
                        }
                        return iso < todayYmd ? (
                          <div
                            key={slot.label}
                            className="w-full rounded-lg border border-champagne/30 bg-ivory/70 p-2 text-left text-[11px] text-muted"
                          >
                            Past ({slot.start}–{slot.end})
                          </div>
                        ) : (
                          <button
                            key={slot.label}
                            type="button"
                            onClick={() => openBookDrawer(iso, hall.id, slot.start, slot.end)}
                            className="w-full rounded-lg border border-emerald-200 bg-emerald-50/80 p-2 text-left text-[11px] font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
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

      {/* DAILY VIEW */}
      {view === "day" && (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleHalls.map((hall) => {
            const iso = ymd(cursor);
            return (
              <div
                key={hall.id}
                className="rounded-xl border border-champagne/60 bg-white/85 p-5 shadow-sm backdrop-blur-md"
              >
                <h3 className="font-heading text-lg font-semibold text-plum">{hall.name}</h3>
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
                          className="flex w-full items-center justify-between rounded-xl bg-[#302039] p-3.5 text-left text-sm text-white shadow-xs transition-transform hover:scale-[1.01]"
                        >
                          <div>
                            <p className="flex items-center gap-1.5 font-semibold">
                              <Check className="h-3.5 w-3.5 rounded-full bg-emerald-500 p-0.5 text-white" />
                              #{booking.booking_no} · {booking.customer_name}
                            </p>
                            <p className="mt-0.5 text-xs text-champagne">{booking.event_category} · {slot.label}</p>
                          </div>
                          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs capitalize">Confirmed</span>
                        </button>
                      );
                    }
                    return iso < todayYmd ? (
                      <div
                        key={slot.label}
                        className="flex w-full items-center justify-between rounded-xl border border-champagne/30 bg-ivory/70 p-3.5 text-left text-sm text-muted"
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <Clock className="h-4 w-4" />{slot.label}
                        </span>
                        <span className="text-xs">Past date</span>
                      </div>
                    ) : (
                      <button
                        key={slot.label}
                        type="button"
                        onClick={() => openBookDrawer(iso, hall.id, slot.start, slot.end)}
                        className="flex w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/90 p-3.5 text-left text-sm text-emerald-900 transition-colors hover:bg-emerald-100"
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <Clock className="h-4 w-4 text-emerald-700" />{slot.label}
                        </span>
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

      {/* Mobile Selected-Day Booking List */}
      <section className="rounded-xl border border-champagne/60 bg-white/85 p-4 shadow-sm backdrop-blur-md md:hidden">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-heading text-base font-semibold text-plum">Bookings on {fmtDate(selectedDate)}</h3>
          <button onClick={() => openBookDrawer(selectedDate)} className={`${btn.primary} py-1.5 text-xs`}>
            <Plus className="h-3.5 w-3.5" />Book
          </button>
        </div>
        {selectedDayBookings.length ? (
          <div className="space-y-2">
            {selectedDayBookings.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedBooking(b)}
                className="flex w-full items-center justify-between rounded-lg bg-[#302039] p-3 text-left text-xs text-white"
              >
                <div>
                  <p className="font-semibold">{b.customer_name} · {b.event_category}</p>
                  <p className="text-champagne">{b.hall_name}</p>
                </div>
                <span className="money font-bold">{inr(b.total_amount)}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted">No bookings on this date. Tap Book to reserve a slot.</p>
        )}
      </section>

      {/* Glassmorphism Right-Side Booking Detail Drawer */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 flex justify-end bg-plum/45 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={() => setSelectedBooking(null)} />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-champagne/70 bg-white/95 shadow-2xl backdrop-blur-lg">
            <header className="flex items-start justify-between border-b border-champagne/40 bg-[#302039] px-6 py-5 text-white">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-champagne">
                  {selectedBooking.txn_id} · Booking #{String(selectedBooking.booking_no).padStart(3, "0")}
                </p>
                <h2 className="mt-1 font-heading text-xl font-semibold !text-white">{selectedBooking.customer_name}</h2>
                <p className="text-xs text-white/75">{selectedBooking.customer_phone}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                aria-label="Close details"
                className="rounded-md p-1.5 text-white/80 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <div className="rounded-xl border border-champagne/50 bg-ivory/80 p-4 text-sm">
                <dl className="space-y-2.5">
                  <div className="flex justify-between">
                    <dt className="text-muted">Booking Status</dt>
                    <dd>
                      {selectedBooking.status === "cancelled" ? (
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                          Cancelled
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          Confirmed
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Event Type</dt>
                    <dd className="font-medium text-plum">{selectedBooking.event_category}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Hall</dt>
                    <dd className="font-medium text-plum">{selectedBooking.hall_name}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Date & Time</dt>
                    <dd className="font-medium text-plum">
                      {fmtDate(selectedBooking.start_at)} ·{" "}
                      {new Date(selectedBooking.start_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} –{" "}
                      {new Date(selectedBooking.end_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-champagne/50 bg-white p-4 text-sm shadow-xs">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted">Payment Summary</span>
                  <span
                    className={clsx(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      selectedBooking.payment_status === "Fully Paid"
                        ? "bg-emerald-100 text-[#16834A]"
                        : selectedBooking.payment_status === "Pending"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-red-100 text-red-700",
                    )}
                  >
                    {selectedBooking.payment_status}
                  </span>
                </div>
                <dl className="space-y-2">
                  <div className="flex justify-between">
                    <dt className="text-muted">Total Booking Amount</dt>
                    <dd className="money font-semibold text-plum">{inr(selectedBooking.total_amount)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Total Paid</dt>
                    <dd className="money font-semibold text-plum">{inr(selectedBooking.total_paid)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-champagne/40 pt-2 text-base">
                    <dt className="font-semibold text-plum">Outstanding Balance</dt>
                    <dd
                      className="money font-bold"
                      style={{ color: selectedBooking.pending_balance > 0 ? "#DC2626" : "#16834A" }}
                    >
                      {inr(selectedBooking.pending_balance)}
                    </dd>
                  </div>
                </dl>
              </div>

              {selectedBooking.status === "cancelled" && (
                <div className="rounded-xl border border-red-200 bg-red-50/80 p-4 text-sm">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-red-800">
                      Cancellation &amp; Refund Details
                    </span>
                    <span
                      className={clsx(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        selectedBooking.refund_status === "refund_completed"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-gray-200 text-gray-700",
                      )}
                    >
                      {selectedBooking.refund_status === "refund_completed"
                        ? "Refund Completed"
                        : (selectedBooking.refund_amount ?? 0) > 0
                          ? "Not Yet Processed"
                          : "No Refund"}
                    </span>
                  </div>
                  <dl className="space-y-1.5 text-xs sm:text-sm">
                    <div className="flex justify-between">
                      <dt className="text-red-700">Refund Amount</dt>
                      <dd className="money font-semibold text-red-800">{inr(selectedBooking.refund_amount ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-red-700">Non-refundable</dt>
                      <dd className="money font-semibold text-plum">
                        {inr(
                          selectedBooking.non_refundable_amount ??
                            Math.max(0, selectedBooking.total_amount - (selectedBooking.refund_amount ?? 0)),
                        )}
                      </dd>
                    </div>
                    {selectedBooking.cancellation_reason && (
                      <div className="pt-1 text-xs text-red-800">
                        <span className="font-semibold">Reason:</span> {selectedBooking.cancellation_reason}
                      </div>
                    )}
                  </dl>
                </div>
              )}

              <div className="rounded-xl border border-champagne/50 bg-white p-4 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Additional Services &amp; Vendors</p>
                {selectedBooking.vendor_links?.length ? (
                  <ul className="mt-2 space-y-1">
                    {selectedBooking.vendor_links.map((v) => (
                      <li key={v.id} className="text-sm font-medium text-plum">
                        •{" "}
                        {isStaffPortal ? (
                          <span>{v.name}</span>
                        ) : (
                          <Link href={`/admin/vendors/${v.id}`} className="text-royal underline hover:text-plum">
                            {v.name}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : selectedBooking.vendors.length ? (
                  <ul className="mt-2 space-y-1">
                    {selectedBooking.vendors.map((v) => (
                      <li key={v} className="text-sm font-medium text-plum">• {v}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-muted">No additional vendor services assigned.</p>
                )}
              </div>
            </div>

            <footer className="flex flex-wrap gap-2.5 border-t border-champagne/40 bg-ivory/70 p-4">
              {!isStaffPortal && (
                <Link href={`/admin/bookings/${selectedBooking.id}`} className={`${btn.royal} flex-1`}>
                  <ExternalLink className="h-4 w-4" />View Details
                </Link>
              )}
              {selectedBooking.status !== "cancelled" && (
                <Link href={`${paymentsPath}?booking=${selectedBooking.id}`} className={`${btn.primary} flex-1`}>
                  <Edit3 className="h-4 w-4" />Record Payment
                </Link>
              )}
              {!isStaffPortal && selectedBooking.status !== "cancelled" && (
                <button
                  type="button"
                  onClick={() => setCancelTarget(selectedBooking)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100"
                >
                  <Ban className="h-4 w-4" />Cancel Booking
                </button>
              )}
            </footer>
          </aside>
        </div>
      )}

      {/* Existing New Booking Side Drawer */}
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
        floors={floors}
        roomPricing={roomPricing}
        bookedFloorSlots={bookedFloorSlots}
        vendors={vendors}
        initialDate={drawerInit.date}
        initialHallId={drawerInit.hallId}
        initialStart={drawerInit.start}
        initialEnd={drawerInit.end}
        isAdmin={isAdmin}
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
              {confirmedModal.sessionLabel && (
                <div className="flex justify-between">
                  <dt className="text-muted">Session</dt>
                  <dd className="font-medium text-plum">{confirmedModal.sessionLabel}</dd>
                </div>
              )}
              {confirmedModal.floorNames && confirmedModal.floorNames.length > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Selected Floors</dt>
                  <dd className="font-medium text-plum">{confirmedModal.floorNames.join(", ")}</dd>
                </div>
              )}
              {confirmedModal.finalAmount != null && (
                <div className="flex justify-between">
                  <dt className="text-muted">Final Amount</dt>
                  <dd className="money font-bold text-royal">{inr(confirmedModal.finalAmount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-muted">Status</dt>
                <dd>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                    {confirmedModal.status}
                  </span>
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap gap-2">
              {confirmedModal.bookingReceiptId && !isStaffPortal && (
                <Link href={`/admin/booking-receipts/${confirmedModal.bookingReceiptId}`} className={`${btn.royal} flex-1`}>
                  View Receipt
                </Link>
              )}
              {confirmedModal.bookingId && !isStaffPortal && (
                <Link href={`/admin/bookings/${confirmedModal.bookingId}`} className={`${btn.secondary} flex-1`}>
                  View Booking
                </Link>
              )}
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

      {/* Booking Calendar Table with Vendor Column */}
      {!isStaffPortal && bookings.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-champagne/60 bg-white/95 shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-champagne/40 px-5 py-3.5">
            <div>
              <h2 className="font-heading text-base font-semibold text-plum">Confirmed Bookings &amp; Assigned Vendors</h2>
              <p className="text-xs text-muted">Click a vendor name to open their individual financial profile and booking history.</p>
            </div>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-[#302039] text-xs uppercase tracking-wider text-white">
                <tr>
                  <th className="px-4 py-3">Booking ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Vendor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne/30">
                {bookings.slice(0, 30).map((b) => (
                  <tr key={b.id} className={clsx("hover:bg-ivory/60", b.status === "cancelled" && "bg-red-50/40")}>
                    <td className="px-4 py-3 font-semibold text-plum">
                      <Link href={`/admin/bookings/${b.id}`} className="underline hover:text-royal">
                        SMS{String(b.booking_no).padStart(3, "0")}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-plum">{b.customer_name}</td>
                    <td className="px-4 py-3 text-plum">{b.event_category}</td>
                    <td className="px-4 py-3 text-muted">{fmtDate(b.start_at)}</td>
                    <td className="px-4 py-3">
                      {b.status === "cancelled" ? (
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                          Cancelled
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          Confirmed
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {b.vendor_links?.length ? (
                        <div className="flex flex-wrap gap-1.5">
                          {b.vendor_links.map((v) => (
                            <Link
                              key={v.id}
                              href={`/admin/vendors/${v.id}`}
                              className="rounded-full bg-lavender px-2.5 py-0.5 text-xs font-medium text-plum ring-1 ring-champagne/50 hover:bg-champagne/40"
                            >
                              {v.name}
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <BookingCancellationModal
        open={Boolean(cancelTarget)}
        booking={
          cancelTarget
            ? {
                id: cancelTarget.id,
                booking_no: cancelTarget.booking_no,
                customer_name: cancelTarget.customer_name,
                event_category: cancelTarget.event_category,
                event_date: cancelTarget.start_at,
                total_amount: cancelTarget.total_amount,
                total_paid: cancelTarget.total_paid,
              }
            : null
        }
        onClose={() => setCancelTarget(null)}
        onSuccess={() => {
          setCancelTarget(null);
          setSelectedBooking(null);
          router.refresh();
        }}
      />
    </div>
  );
}
