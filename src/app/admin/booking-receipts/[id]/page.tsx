import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { btn, fmtDate, inr } from "@/components/ui";
import { derivePaymentStatus } from "@/lib/booking-pricing";
import { PrintReceiptButton } from "@/app/admin/receipts/[id]/print-button";

export default async function BookingConfirmationReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const { data: r } = await supabase
    .from("booking_receipts")
    .select(`
      *,
      bookings(
        id, booking_no, event_category, start_at, session_type,
        complimentary_rooms, ac_rooms, non_ac_rooms, total_amount, created_at,
        customers(full_name, phone, email),
        halls(name)
      )
    `)
    .eq("id", id)
    .maybeSingle();

  if (!r) notFound();

  const b = r.bookings as unknown as {
    id: string;
    booking_no: number;
    event_category: string;
    start_at: string;
    session_type: string | null;
    complimentary_rooms: number;
    ac_rooms: number;
    non_ac_rooms: number;
    total_amount: number;
    created_at: string;
    customers: { full_name: string; phone: string; email: string | null };
    halls: { name: string } | null;
  };

  const [floorsRes, balRes] = await Promise.all([
    supabase.from("booking_floors").select("session, rate, floors(name)").eq("booking_id", b.id),
    supabase.from("booking_balances").select("net_received, pending_balance").eq("booking_id", b.id).maybeSingle(),
  ]);

  const floorNames = Array.from(
    new Set((floorsRes.data ?? []).map((f) => (f.floors as unknown as { name: string } | null)?.name).filter(Boolean)),
  );
  const actualPaid = Number(balRes.data?.net_received ?? 0);
  const finalAmount = Number(r.final_amount);
  const balance = Math.max(finalAmount - actualPaid, 0);
  const payStatus = derivePaymentStatus(finalAmount, actualPaid);

  const sessionLabel =
    b.session_type === "both"
      ? "Morning & Evening Sessions"
      : b.session_type === "morning"
        ? "Morning Session"
        : b.session_type === "evening"
          ? "Evening Session"
          : "Full Day";

  const waText = encodeURIComponent(
    `S.M.S Party Hall - Booking Confirmation\nReceipt: ${r.receipt_no}\nBooking ID: #${String(b.booking_no).padStart(3, "0")}\nCustomer: ${b.customers.full_name}\nEvent: ${b.event_category} on ${fmtDate(b.start_at)} (${sessionLabel})\nFloors: ${floorNames.join(", ") || b.halls?.name || "Main Hall"}\nFinal Amount: ${inr(finalAmount)}\nPaid: ${inr(actualPaid)}\nBalance: ${inr(balance)} (${payStatus})`,
  );
  const waHref = `https://wa.me/91${b.customers.phone.replace(/\D/g, "").slice(-10)}?text=${waText}`;

  const phone = process.env.NEXT_PUBLIC_HALL_PHONE;
  const address = process.env.NEXT_PUBLIC_HALL_ADDRESS;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href={`/admin/bookings/${b.id}`} className={btn.secondary}>Back to Booking</Link>
        <div className="flex gap-2">
          <a href={waHref} target="_blank" rel="noreferrer" className={btn.royal}>
            <MessageCircle className="h-4 w-4 text-emerald-400" />Share via WhatsApp
          </a>
          <PrintReceiptButton />
        </div>
      </div>

      <article className="rounded-xl border border-champagne bg-white p-8 shadow-sm print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-champagne pb-6">
          <div className="flex items-center gap-3">
            <Image src="/logo.jpg" alt="S.M.S Party Hall" width={56} height={56} className="h-14 w-14 rounded-md border border-champagne object-cover" />
            <div>
              <p className="font-heading text-2xl font-bold text-[#302039]">S.M.S Party Hall</p>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#50365F]">
                Booking Confirmation Receipt
              </p>
              {(phone || address) && (
                <p className="mt-0.5 text-[11px] text-muted">{[phone, address].filter(Boolean).join(" · ")}</p>
              )}
            </div>
          </div>
          <div className="text-right text-sm">
            <p className="font-bold text-[#302039]">{r.receipt_no}</p>
            <p className="text-xs text-muted">Issued {fmtDate(r.issued_at)}</p>
          </div>
        </header>

        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase text-muted">Customer</dt>
            <dd className="mt-0.5 font-semibold text-plum">{b.customers.full_name}</dd>
            <dd className="text-xs text-muted">{b.customers.phone}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase text-muted">Booking Details</dt>
            <dd className="mt-0.5 font-semibold text-plum">
              Booking #{String(b.booking_no).padStart(3, "0")} · {b.event_category}
            </dd>
            <dd className="text-xs text-muted">Booked on {fmtDate(b.created_at)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase text-muted">Event Date &amp; Session</dt>
            <dd className="mt-0.5 font-medium text-plum">{fmtDate(b.start_at)} · {sessionLabel}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase text-muted">Selected Floors</dt>
            <dd className="mt-0.5 font-medium text-plum">{floorNames.length ? floorNames.join(", ") : b.halls?.name ?? "—"}</dd>
          </div>
        </dl>

        <div className="mt-5 rounded-lg border border-champagne/60 bg-ivory p-4 text-xs">
          <p className="font-semibold uppercase tracking-wide text-muted">Room Allocation</p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
            <div>Complimentary: <b>{b.complimentary_rooms}</b></div>
            <div>AC Extra: <b>{b.ac_rooms}</b></div>
            <div>Non-AC Extra: <b>{b.non_ac_rooms}</b></div>
          </div>
        </div>

        <div className="mt-5 rounded-lg border border-champagne bg-ivory/70 p-5 text-sm">
          <div className="flex justify-between py-1">
            <span className="text-muted">Hall Charges</span>
            <span className="money">{inr(Number(r.hall_charges))}</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-muted">Additional Room Charges</span>
            <span className="money">{inr(Number(r.room_charges))}</span>
          </div>
          {Number(r.other_charges) > 0 && (
            <div className="flex justify-between py-1">
              <span className="text-muted">Other Applicable Charges</span>
              <span className="money">{inr(Number(r.other_charges))}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-champagne/50 py-1.5 font-medium">
            <span>Subtotal</span>
            <span className="money">{inr(Number(r.subtotal_amount))}</span>
          </div>
          {Number(r.discount_amount) > 0 && (
            <div className="flex justify-between py-1 text-emerald-700">
              <span>Discount</span>
              <span className="money">−{inr(Number(r.discount_amount))}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-champagne py-2 text-base font-bold text-[#302039]">
            <span>Final Booking Amount</span>
            <span className="money">{inr(finalAmount)}</span>
          </div>
          <div className="flex justify-between py-1 text-emerald-800">
            <span>Amount Received (Actual Payments)</span>
            <span className="money font-semibold">{inr(actualPaid)}</span>
          </div>
          <div className="mt-1 flex justify-between border-t border-champagne/60 pt-2 text-base font-bold">
            <span>Outstanding Balance</span>
            <span className="money" style={{ color: balance > 0 ? "#DC2626" : "#16834A" }}>{inr(balance)}</span>
          </div>
        </div>

        <footer className="mt-6 flex items-center justify-between border-t border-champagne/60 pt-4 text-xs text-muted">
          <div>
            Payment Status: <b className="text-plum">{payStatus}</b>
          </div>
          <p className="font-heading text-sm text-[#302039]">Thank you for choosing S.M.S Party Hall</p>
        </footer>
      </article>
    </div>
  );
}
