import Link from "next/link";
import { notFound } from "next/navigation";
import { clsx } from "clsx";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, btn, fmtDate, inr } from "@/components/ui";
import { BOOKING_STATUSES, BOOKING_STYLE, type BookingStatus } from "@/lib/constants";
import { updateBookingStatus } from "../actions";

export default async function BookingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string }>;
}) {
  const { id } = await params;
  const { err } = await searchParams;
  const supabase = await createClient();

  const [bRes, balRes, payRes, assignRes] = await Promise.all([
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
  ]);

  const b = bRes.data;
  if (!b) notFound();

  const c = b.customers as unknown as { id: string; full_name: string; phone: string; email: string | null };
  const h = b.halls as unknown as { name: string; capacity: number | null };
  const pkg = b.packages as unknown as { name: string } | null;
  const net = Number(balRes.data?.net_received ?? 0);
  const pending = Number(balRes.data?.pending_balance ?? b.total_amount);

  return (
    <>
      <PageHeader
        title={`Booking #${b.booking_no} — ${c.full_name}`}
        subtitle={`${b.event_category} · ${h.name} · ${fmtDate(b.start_at)}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/payments?booking=${b.id}`} className={btn.primary}>Record Payment</Link>
            <Link href={`/admin/customers/${c.id}`} className={btn.secondary}>Customer Profile</Link>
          </div>
        }
      />

      {err && (
        <div role="alert" className="mb-4 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {err}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card
            title="Event & Hall Details"
            action={
              <span className={clsx("rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize", BOOKING_STYLE[b.status as BookingStatus])}>
                {b.status}
              </span>
            }
          >
            <dl className="grid gap-4 sm:grid-cols-2">
              {[
                ["Customer", `${c.full_name} (${c.phone})`],
                ["Hall", h.capacity ? `${h.name} (${h.capacity} cap)` : h.name],
                ["Event Category", b.event_category],
                ["Package", pkg?.name ?? "Custom"],
                [
                  "Event Slot",
                  `${fmtDate(b.start_at)} · ${new Date(b.start_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} – ${new Date(b.end_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`,
                ],
                ["Buffers", `${b.setup_buffer_minutes}m setup / ${b.cleanup_buffer_minutes}m cleanup`],
                ["Guest Count", b.guest_count ? String(b.guest_count) : "—"],
                ["Related Enquiry", b.enquiry_id ? "Linked" : "Direct booking"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs uppercase tracking-wide text-muted">{k}</dt>
                  <dd className="mt-0.5 text-sm">{v}</dd>
                </div>
              ))}
            </dl>
            {b.notes && (
              <div className="mt-4 border-t border-champagne/40 pt-3">
                <p className="text-xs uppercase tracking-wide text-muted">Notes</p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{b.notes}</p>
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
            title="Vendor Assignments & Requirements"
            action={<Link href={`/admin/referrals?booking=${b.id}`} className="text-sm text-royal hover:underline">+ Assign / Refer vendor</Link>}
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
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Total Agreed Amount</dt>
                <dd className="money">{inr(Number(b.total_amount))}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Net Payments Received</dt>
                <dd className="money text-success">{inr(net)}</dd>
              </div>
              <div className="flex justify-between border-t border-champagne/40 pt-3 text-base">
                <dt className="font-medium">Pending Balance</dt>
                <dd className="money text-royal">{inr(pending)}</dd>
              </div>
            </dl>
          </Card>

          <Card title="Booking Status">
            <p className="mb-3 text-xs text-muted">
              Confirming locks the hall slot and checks for overlapping bookings or active holds.
            </p>
            <div className="flex flex-wrap gap-2">
              {BOOKING_STATUSES.map((s) => (
                <form key={s} action={updateBookingStatus.bind(null, b.id, s)}>
                  <button
                    disabled={s === b.status}
                    className={
                      s === b.status
                        ? "rounded-full bg-royal px-3 py-1 text-xs font-medium capitalize text-white"
                        : "rounded-full border border-plum/20 px-3 py-1 text-xs capitalize hover:bg-ivory"
                    }
                  >
                    {s}
                  </button>
                </form>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
