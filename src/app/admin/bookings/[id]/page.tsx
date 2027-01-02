import Link from "next/link";
import { notFound } from "next/navigation";
import { clsx } from "clsx";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, btn, fmtDate, inr } from "@/components/ui";
import { BOOKING_STYLE, type BookingStatus } from "@/lib/constants";
import {
  decodeAllocationMeta,
  DEFAULT_FLOORS,
  DEFAULT_ROOM_PRICING,
  derivePaymentStatus,
  getComplimentaryRooms,
  inferFloorsAndRoomsFromAmount,
  inferSessionFromTimes,
  type BookingSession,
} from "@/lib/booking-pricing";
import { BookingEditDeleteClient } from "./edit-delete-client";

export default async function BookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const [bRes, balRes, payRes, assignRes, bFloorsRes, bRecRes, floorsRes, settingsRes, vendorsRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("*, customers(id, full_name, phone, email), halls(name, capacity), packages(name)")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase.from("booking_balances").select("net_received, pending_balance").eq("booking_id", id).maybeSingle(),
    supabase
      .from("payments")
      .select("id, txn_no, kind, amount, mode, txn_date, reference, receipts(id, receipt_no)")
      .eq("booking_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("vendor_assignments")
      .select("id, requirements, progress, vendors(id, name, category)")
      .eq("booking_id", id),
    supabase.from("booking_floors").select("floor_id, session, rate, floors(name)").eq("booking_id", id),
    supabase.from("booking_receipts").select("id, receipt_no").eq("booking_id", id).maybeSingle(),
    supabase.from("floors").select("id, code, name, base_rate, sort_order").eq("is_active", true).order("sort_order"),
    supabase.from("app_settings").select("ac_room_price, non_ac_room_price, two_room_event_types").eq("id", true).maybeSingle(),
    supabase.from("vendors").select("id, name, category").eq("is_active", true).is("deleted_at", null).order("name"),
  ]);

  const b = bRes.data;
  if (!b) notFound();

  const c = b.customers as unknown as { id: string; full_name: string; phone: string; email: string | null };
  const h = b.halls as unknown as { name: string; capacity: number | null };
  const net = Number(balRes.data?.net_received ?? 0);
  const finalAmount = Number(b.total_amount);
  const pending = Math.max(Number(balRes.data?.pending_balance ?? finalAmount), 0);
  const payStatus = derivePaymentStatus(finalAmount, net);

  const { meta: allocMeta, cleanNotes } = decodeAllocationMeta(b.notes);

  const dbFloorIds = Array.from(new Set((bFloorsRes.data ?? []).map((f) => f.floor_id)));
  const dbFloorNames = Array.from(
    new Set((bFloorsRes.data ?? []).map((f) => (f.floors as unknown as { name: string } | null)?.name).filter(Boolean)),
  );
  const floorIds = dbFloorIds.length ? dbFloorIds : (allocMeta?.floorIds ?? []);
  const floorNames = dbFloorNames.length ? dbFloorNames : (allocMeta?.floorNames ?? []);

  const floors = floorsRes.data?.length
    ? floorsRes.data.map((f) => ({ ...f, base_rate: Number(f.base_rate) }))
    : DEFAULT_FLOORS;
  const roomPricing = settingsRes.data
    ? {
        ac_room_price: Number(settingsRes.data.ac_room_price ?? DEFAULT_ROOM_PRICING.ac_room_price),
        non_ac_room_price: Number(settingsRes.data.non_ac_room_price ?? DEFAULT_ROOM_PRICING.non_ac_room_price),
        two_room_event_types: settingsRes.data.two_room_event_types ?? DEFAULT_ROOM_PRICING.two_room_event_types,
      }
    : DEFAULT_ROOM_PRICING;

  const resolvedSession: BookingSession =
    (b.session_type as BookingSession) ||
    allocMeta?.session ||
    inferSessionFromTimes(b.start_at, b.end_at);

  const inferred =
    floorNames.length === 0
      ? inferFloorsAndRoomsFromAmount({
          totalAmount: finalAmount,
          session: resolvedSession,
          floors,
          acRoomPrice: roomPricing.ac_room_price,
          nonAcRoomPrice: roomPricing.non_ac_room_price,
        })
      : null;

  const resolvedFloorIds = floorIds.length ? floorIds : (inferred?.floorIds ?? []);
  const resolvedFloorNames = floorNames.length ? floorNames : (inferred?.floorNames ?? []);

  const resolvedCompRooms =
    b.complimentary_rooms != null
      ? Number(b.complimentary_rooms)
      : allocMeta?.complimentaryRooms != null
        ? allocMeta.complimentaryRooms
        : getComplimentaryRooms(
            b.event_category,
            resolvedFloorIds.length === 0 || resolvedFloorIds.length >= floors.length
              ? undefined
              : roomPricing.two_room_event_types,
          );

  const resolvedAcRooms =
    b.ac_rooms != null
      ? Number(b.ac_rooms)
      : allocMeta?.acRooms != null
        ? allocMeta.acRooms
        : (inferred?.acRooms ?? 0);
  const resolvedNonAcRooms =
    b.non_ac_rooms != null
      ? Number(b.non_ac_rooms)
      : allocMeta?.nonAcRooms != null
        ? allocMeta.nonAcRooms
        : (inferred?.nonAcRooms ?? 0);

  const vendorIds = (assignRes.data ?? [])
    .map((a) => (a.vendors as unknown as { id: string } | null)?.id)
    .filter((v): v is string => Boolean(v));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Booking #${String(b.booking_no).padStart(3, "0")} — ${c.full_name}`}
        subtitle={`${b.event_category} · ${resolvedFloorNames.length ? resolvedFloorNames.join(", ") : h.name} · ${fmtDate(b.start_at)}`}
        action={
          <div className="flex flex-wrap gap-2">
            {bRecRes.data && (
              <Link href={`/admin/booking-receipts/${bRecRes.data.id}`} className={btn.royal}>
                Confirmation Receipt ({bRecRes.data.receipt_no})
              </Link>
            )}
            <Link href={`/admin/payments?booking=${b.id}`} className={btn.primary}>Record Payment</Link>
            <Link href={`/admin/expenses/functions?booking=${b.id}`} className={btn.secondary}>Function Expenses</Link>
            <BookingEditDeleteClient
              booking={{
                id: b.id,
                booking_no: b.booking_no,
                status: b.status,
                total_amount: finalAmount,
                total_paid: net,
                customer_id: c.id,
                customer_name: c.full_name,
                customer_phone: c.phone,
                customer_email: c.email,
                event_category: b.event_category,
                event_date: b.start_at.slice(0, 10),
                session: resolvedSession,
                floor_ids: resolvedFloorIds,
                guest_count: b.guest_count,
                ac_rooms: resolvedAcRooms,
                non_ac_rooms: resolvedNonAcRooms,
                other_charges: Number(b.other_charges ?? 0),
                discount_amount: Number(b.discount_amount ?? 0),
                vendor_ids: vendorIds,
                notes: cleanNotes,
              }}
              floors={floors}
              roomPricing={roomPricing}
              vendors={vendorsRes.data ?? []}
            />
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card
            title="Event, Floors & Room Allocation"
            action={
              <span className={clsx("rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize", BOOKING_STYLE[b.status as BookingStatus])}>
                {b.status}
              </span>
            }
          >
            <dl className="grid gap-4 sm:grid-cols-2">
              {[
                ["Customer", `${c.full_name} (${c.phone})`],
                ["Selected Floors", resolvedFloorNames.length ? resolvedFloorNames.join(", ") : h.name],
                ["Session", resolvedSession === "both" ? "Morning & Evening (Full day)" : `${resolvedSession} session`],
                ["Event Category", b.event_category],
                ["Event Date", fmtDate(b.start_at)],
                ["Guest Count", b.guest_count ? String(b.guest_count) : "—"],
                ["Complimentary Rooms", `${resolvedCompRooms} (₹0)`],
                ["Additional Rooms", `${resolvedAcRooms} AC · ${resolvedNonAcRooms} Non-AC`],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs uppercase tracking-wide text-muted">{k}</dt>
                  <dd className="mt-0.5 text-sm capitalize">{v}</dd>
                </div>
              ))}
            </dl>
            {cleanNotes && (
              <div className="mt-4 border-t border-champagne/40 pt-3">
                <p className="text-xs uppercase tracking-wide text-muted">Notes</p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{cleanNotes}</p>
              </div>
            )}
          </Card>

          <Card
            title="Payment History"
            action={<Link href={`/admin/payments?booking=${b.id}`} className="text-sm text-royal hover:underline">+ Record payment</Link>}
          >
            {payRes.data?.length ? (
              <ul className="divide-y divide-champagne/40">
                {payRes.data.map((p) => {
                  const rec = (p.receipts as unknown as { id: string; receipt_no: string }[] | null)?.[0];
                  return (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                      <div>
                        <p className="font-medium capitalize">TXN-{p.txn_no} · {p.kind} ({p.mode})</p>
                        <p className="text-xs text-muted">{fmtDate(p.txn_date)}{p.reference ? ` · Ref: ${p.reference}` : ""}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="money">{p.kind === "refund" ? "−" : ""}{inr(Number(p.amount))}</span>
                        {rec && (
                          <Link href={`/admin/receipts/${rec.id}`} className={`${btn.secondary} py-1 text-xs`}>
                            Receipt {rec.receipt_no}
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState title="No payments recorded yet" />
            )}
          </Card>

          <Card
            title="Vendor Services"
            action={<Link href="/admin/vendors" className="text-sm text-royal hover:underline">Manage Vendor Financials</Link>}
          >
            {assignRes.data?.length ? (
              <ul className="divide-y divide-champagne/40">
                {assignRes.data.map((a) => {
                  const v = a.vendors as unknown as { id: string; name: string; category: string };
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <div>
                        <p className="font-medium">{v.name} <span className="text-xs capitalize text-muted">({v.category.replace("_", " ")})</span></p>
                        {a.requirements && <p className="text-xs text-muted">{a.requirements}</p>}
                      </div>
                      <span className="rounded-full bg-champagne/50 px-2.5 py-0.5 text-xs capitalize">{a.progress.replace("_", " ")}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState title="No vendors assigned yet" />
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Financial Summary">
            <dl className="space-y-2.5 text-sm">
              {Number(b.hall_charges ?? 0) > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Hall Charges</dt>
                  <dd className="money">{inr(Number(b.hall_charges))}</dd>
                </div>
              )}
              {Number(b.room_charges ?? 0) > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Additional Room Charges</dt>
                  <dd className="money">{inr(Number(b.room_charges))}</dd>
                </div>
              )}
              {Number(b.discount_amount ?? 0) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <dt>Discount</dt>
                  <dd className="money">−{inr(Number(b.discount_amount))}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-champagne/40 pt-2">
                <dt className="font-medium text-plum">Final Booking Amount</dt>
                <dd className="money font-bold text-plum">{inr(finalAmount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Total Payments Received</dt>
                <dd className="money text-emerald-800">{inr(net)}</dd>
              </div>
              <div className="flex justify-between border-t border-champagne/40 pt-3 text-base">
                <dt className="font-semibold">Outstanding Balance</dt>
                <dd className="money font-bold" style={{ color: pending > 0 ? "#DC2626" : "#16834A" }}>
                  {inr(pending)}
                </dd>
              </div>
              <div className="flex justify-between pt-1 text-xs">
                <dt className="text-muted">Payment Status</dt>
                <dd className="font-semibold text-plum">{payStatus}</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
