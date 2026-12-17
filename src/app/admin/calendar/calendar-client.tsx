"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { clsx } from "clsx";
import { BOOKING_STYLE, type BookingStatus } from "@/lib/constants";
import { btn, inputCls } from "@/components/ui";
import { createHold, releaseHold } from "../bookings/actions";

export type CalBooking = {
  id: string;
  booking_no: number;
  hall_id: string;
  hall_name: string;
  customer_name: string;
  event_category: string;
  start_at: string;
  end_at: string;
  status: BookingStatus;
};

export type CalHold = {
  id: string;
  hall_id: string;
  hall_name: string;
  customer_name: string | null;
  start_at: string;
  end_at: string;
  expires_at: string;
};

export function CalendarClient({
  halls,
  bookings,
  holds,
  customers,
}: {
  halls: { id: string; name: string }[];
  bookings: CalBooking[];
  holds: CalHold[];
  customers: { id: string; label: string }[];
}) {
  const [view, setView] = useState<"month" | "week" | "day" | "hall">("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [hallFilter, setHallFilter] = useState("");
  const [sideOpen, setSideOpen] = useState(true);

  const visibleBookings = useMemo(
    () => bookings.filter((b) => (!hallFilter || b.hall_id === hallFilter) && b.status !== "cancelled"),
    [bookings, hallFilter],
  );
  const visibleHolds = useMemo(
    () => holds.filter((h) => !hallFilter || h.hall_id === hallFilter),
    [holds, hallFilter],
  );

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const monthDays = useMemo(() => {
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = Array.from({ length: startOffset }, () => null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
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

  const ymd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const onDate = (isoDate: string) => ({
    dayBookings: visibleBookings.filter((b) => b.start_at.slice(0, 10) === isoDate),
    dayHolds: visibleHolds.filter((h) => h.start_at.slice(0, 10) === isoDate),
  });

  const shift = (dir: -1 | 1) => {
    const next = new Date(cursor);
    if (view === "month") next.setMonth(next.getMonth() + dir);
    else if (view === "week") next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setCursor(next);
  };

  const selectedData = onDate(selectedDate);
  const busyHallIds = new Set([
    ...selectedData.dayBookings.filter((b) => b.status === "confirmed").map((b) => b.hall_id),
    ...selectedData.dayHolds.map((h) => h.hall_id),
  ]);

  return (
    <div className="space-y-4">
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
          <button onClick={() => { const t = new Date(); setCursor(t); setSelectedDate(ymd(t)); }} className={btn.secondary}>
            Today
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select value={hallFilter} onChange={(e) => setHallFilter(e.target.value)} className={`${inputCls} w-auto`} aria-label="Filter hall">
            <option value="">All halls</option>
            {halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
          <div className="flex rounded-md border border-plum/15 bg-ivory p-0.5 text-xs font-medium">
            {(["month", "week", "day", "hall"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={clsx("rounded px-3 py-1.5 capitalize", view === v ? "bg-royal text-white" : "text-plum hover:bg-white")}
              >
                {v === "hall" ? "Hall-wise" : v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-royal" />Confirmed</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-gold" />Provisional</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-danger/40" />Temporary Hold</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-champagne" />Completed</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className={clsx(sideOpen ? "lg:col-span-2" : "lg:col-span-3")}>
          {view === "month" && (
            <div className="overflow-hidden rounded-lg border border-champagne/60 bg-white">
              <div className="grid grid-cols-7 border-b border-champagne/40 bg-ivory text-center text-xs font-medium text-muted">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-2">{d}</div>)}
              </div>
              <div className="grid grid-cols-7">
                {monthDays.map((d, i) => {
                  if (!d) return <div key={`e-${i}`} className="min-h-[92px] border-b border-r border-champagne/30 bg-ivory/40" />;
                  const iso = ymd(d);
                  const { dayBookings, dayHolds } = onDate(iso);
                  const isSelected = iso === selectedDate;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => { setSelectedDate(iso); setSideOpen(true); }}
                      className={clsx(
                        "flex min-h-[92px] flex-col items-stretch border-b border-r border-champagne/30 p-1.5 text-left transition-colors hover:bg-ivory/70",
                        isSelected && "ring-2 ring-inset ring-gold",
                      )}
                    >
                      <span className="text-xs font-semibold text-plum">{d.getDate()}</span>
                      <div className="mt-1 space-y-1">
                        {dayBookings.slice(0, 2).map((b) => (
                          <div key={b.id} className={clsx("truncate rounded px-1.5 py-0.5 text-[10px] font-medium", BOOKING_STYLE[b.status])}>
                            {b.hall_name}: {b.customer_name}
                          </div>
                        ))}
                        {dayHolds.slice(0, 1).map((h) => (
                          <div key={h.id} className="truncate rounded bg-danger/15 px-1.5 py-0.5 text-[10px] font-medium text-danger">
                            Hold: {h.hall_name}
                          </div>
                        ))}
                        {dayBookings.length + dayHolds.length > 3 && (
                          <span className="block text-[10px] text-muted">+{dayBookings.length + dayHolds.length - 3} more</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {view === "week" && (
            <div className="grid gap-3 sm:grid-cols-7">
              {weekDays.map((d) => {
                const iso = ymd(d);
                const { dayBookings, dayHolds } = onDate(iso);
                return (
                  <div
                    key={iso}
                    onClick={() => { setSelectedDate(iso); setSideOpen(true); }}
                    className={clsx(
                      "cursor-pointer rounded-lg border bg-white p-3",
                      iso === selectedDate ? "border-gold ring-1 ring-gold" : "border-champagne/60",
                    )}
                  >
                    <p className="text-xs font-semibold text-plum">
                      {d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {dayBookings.map((b) => (
                        <Link key={b.id} href={`/admin/bookings/${b.id}`} className={clsx("block rounded p-1.5 text-xs", BOOKING_STYLE[b.status])}>
                          <p className="font-medium">{b.customer_name}</p>
                          <p className="opacity-80">{b.hall_name}</p>
                        </Link>
                      ))}
                      {dayHolds.map((h) => (
                        <div key={h.id} className="rounded bg-danger/15 p-1.5 text-xs text-danger">
                          Hold · {h.hall_name}
                        </div>
                      ))}
                      {!dayBookings.length && !dayHolds.length && <p className="text-xs text-muted">Available</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {view === "day" && (
            <div className="rounded-lg border border-champagne/60 bg-white p-5">
              <h3 className="font-heading text-lg font-semibold">
                {new Date(selectedDate).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              </h3>
              <div className="mt-4 space-y-2">
                {selectedData.dayBookings.map((b) => (
                  <Link key={b.id} href={`/admin/bookings/${b.id}`} className={clsx("flex items-center justify-between rounded-md border p-3", BOOKING_STYLE[b.status])}>
                    <div>
                      <p className="font-medium">#{b.booking_no} · {b.customer_name} ({b.event_category})</p>
                      <p className="text-xs opacity-80">{b.hall_name}</p>
                    </div>
                    <span className="text-xs capitalize">{b.status}</span>
                  </Link>
                ))}
                {!selectedData.dayBookings.length && <p className="text-sm text-muted">No bookings on this day.</p>}
              </div>
            </div>
          )}

          {view === "hall" && (
            <div className="grid gap-4 md:grid-cols-2">
              {halls.map((h) => {
                const hb = visibleBookings.filter((b) => b.hall_id === h.id && b.start_at.slice(0, 10) >= ymd(new Date()));
                return (
                  <div key={h.id} className="rounded-lg border border-champagne/60 bg-white p-4">
                    <h3 className="font-heading text-base font-semibold">{h.name}</h3>
                    <div className="mt-3 space-y-2">
                      {hb.length ? hb.slice(0, 8).map((b) => (
                        <Link key={b.id} href={`/admin/bookings/${b.id}`} className="flex items-center justify-between rounded border border-champagne/40 p-2 text-xs hover:bg-ivory">
                          <span>{b.start_at.slice(0, 10)} · {b.customer_name}</span>
                          <span className={clsx("rounded-full px-2 py-0.5 capitalize", BOOKING_STYLE[b.status])}>{b.status}</span>
                        </Link>
                      )) : <p className="text-xs text-muted">No upcoming bookings.</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {sideOpen && (
          <aside className="space-y-4 rounded-lg border border-champagne/60 bg-white p-5">
            <div className="flex items-center justify-between border-b border-champagne/40 pb-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted">Selected Date</p>
                <p className="font-heading text-lg font-semibold">
                  {new Date(selectedDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                </p>
              </div>
              <button onClick={() => setSideOpen(false)} className="rounded p-1 text-muted hover:bg-ivory" aria-label="Close panel">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Hall Availability</p>
              <ul className="space-y-1.5 text-sm">
                {halls.map((h) => (
                  <li key={h.id} className="flex items-center justify-between rounded bg-ivory px-3 py-1.5">
                    <span>{h.name}</span>
                    <span className={busyHallIds.has(h.id) ? "text-xs font-medium text-danger" : "text-xs font-medium text-success"}>
                      {busyHallIds.has(h.id) ? "Booked / Hold" : "Available"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Bookings on this date</p>
              {selectedData.dayBookings.length ? (
                <ul className="space-y-2">
                  {selectedData.dayBookings.map((b) => (
                    <li key={b.id}>
                      <Link href={`/admin/bookings/${b.id}`} className="block rounded-md border border-champagne/50 p-2.5 text-xs hover:bg-ivory">
                        <div className="flex justify-between font-medium">
                          <span>#{b.booking_no} {b.customer_name}</span>
                          <span className="capitalize">{b.status}</span>
                        </div>
                        <p className="mt-0.5 text-muted">
                          {b.hall_name} · {new Date(b.start_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} –{" "}
                          {new Date(b.end_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">No bookings on this date.</p>
              )}
            </div>

            {selectedData.dayHolds.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Temporary Holds</p>
                <ul className="space-y-2">
                  {selectedData.dayHolds.map((h) => (
                    <li key={h.id} className="flex items-center justify-between rounded-md bg-danger/10 p-2 text-xs text-danger">
                      <span>{h.hall_name}{h.customer_name ? ` · ${h.customer_name}` : ""}</span>
                      <form action={releaseHold.bind(null, h.id)}>
                        <button className="underline">Release</button>
                      </form>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <Link href={`/admin/bookings/new?date=${selectedDate}`} className={`${btn.primary} w-full`}>
              <Plus className="h-4 w-4" />Book on {selectedDate}
            </Link>

            <form action={createHold} className="space-y-2 border-t border-champagne/40 pt-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">Place Temporary Hold</p>
              <input type="hidden" name="event_date" value={selectedDate} />
              <select name="hall_id" required className={`${inputCls} py-1.5 text-xs`}>
                <option value="">Select hall…</option>
                {halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
              <select name="customer_id" className={`${inputCls} py-1.5 text-xs`}>
                <option value="">Customer (optional)</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input name="start_time" type="time" defaultValue="09:00" className={`${inputCls} py-1 text-xs`} />
                <input name="end_time" type="time" defaultValue="22:00" className={`${inputCls} py-1 text-xs`} />
              </div>
              <button className={`${btn.secondary} w-full py-1.5 text-xs`}>Place Hold</button>
            </form>
          </aside>
        )}
      </div>
    </div>
  );
}
