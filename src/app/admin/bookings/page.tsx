import Link from "next/link";
import { Plus } from "lucide-react";
import { clsx } from "clsx";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, btn, fmtDate, inputCls, inr } from "@/components/ui";
import { BOOKING_STATUSES, BOOKING_STYLE, type BookingStatus } from "@/lib/constants";

export default async function BookingsPage({ searchParams }: {
  searchParams: Promise<{ status?: string }>;
}) {
  const sp = await searchParams;
  const status = BOOKING_STATUSES.find((s) => s === sp.status);
  const supabase = await createClient();

  let q = supabase
    .from("bookings")
    .select("id, booking_no, event_category, start_at, end_at, total_amount, status, customers(full_name, phone), halls(name)")
    .is("deleted_at", null)
    .order("start_at", { ascending: false });
  if (status) q = q.eq("status", status);

  const [bookingsRes, balancesRes] = await Promise.all([
    q,
    supabase.from("booking_balances").select("booking_id, net_received, pending_balance"),
  ]);

  const balMap = new Map(
    (balancesRes.data ?? []).map((b) => [b.booking_id, { net: Number(b.net_received), pending: Number(b.pending_balance) }]),
  );

  return (
    <>
      <PageHeader
        title="Bookings"
        subtitle="Provisional holds, confirmed hall bookings, and balances."
        action={<Link href="/admin/bookings/new" className={btn.primary}><Plus className="h-4 w-4" />New Booking</Link>}
      />

      <form className="mb-4 flex flex-wrap gap-2">
        <select name="status" defaultValue={status ?? ""} className={`${inputCls} w-auto`} aria-label="Status">
          <option value="">All statuses</option>
          {BOOKING_STATUSES.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
        </select>
        <button className={btn.royal}>Filter</button>
      </form>

      <Card className="overflow-hidden !p-0">
        {!bookingsRes.data?.length ? (
          <EmptyState
            title="No bookings yet"
            hint="Convert an enquiry or create a new booking to track events and payments."
            action={{ href: "/admin/bookings/new", label: "New Booking" }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-ivory text-xs uppercase tracking-wide text-muted">
                <tr>
                  {["Booking #", "Customer", "Hall", "Event", "Date & Time", "Agreed", "Received", "Pending", "Status"].map((h) => (
                    <th key={h} className="px-4 py-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne/40">
                {bookingsRes.data.map((b) => {
                  const c = b.customers as unknown as { full_name: string; phone: string } | null;
                  const h = b.halls as unknown as { name: string } | null;
                  const bal = balMap.get(b.id) ?? { net: 0, pending: Number(b.total_amount) };
                  return (
                    <tr key={b.id} className="hover:bg-ivory/60">
                      <td className="px-4 py-3 font-medium">
                        <Link href={`/admin/bookings/${b.id}`} className="text-royal hover:underline">#{b.booking_no}</Link>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{c?.full_name}</p>
                        <p className="text-xs text-muted">{c?.phone}</p>
                      </td>
                      <td className="px-4 py-3">{h?.name}</td>
                      <td className="px-4 py-3">{b.event_category}</td>
                      <td className="px-4 py-3 text-xs">
                        {fmtDate(b.start_at)}
                        <span className="block text-muted">
                          {new Date(b.start_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} –{" "}
                          {new Date(b.end_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </td>
                      <td className="money px-4 py-3">{inr(Number(b.total_amount))}</td>
                      <td className="money px-4 py-3 text-success">{inr(bal.net)}</td>
                      <td className="money px-4 py-3">{inr(bal.pending)}</td>
                      <td className="px-4 py-3">
                        <span className={clsx("inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize", BOOKING_STYLE[b.status as BookingStatus])}>
                          {b.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
