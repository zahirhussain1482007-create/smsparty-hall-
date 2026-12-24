import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { btn, fmtDate, inr } from "@/components/ui";
import { PrintReceiptButton } from "./print-button";

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: r } = await supabase
    .from("receipts")
    .select(`
      *,
      payments(txn_no, kind, mode, txn_date, reference),
      bookings(booking_no, event_category, start_at, halls(name), customers(full_name, phone, email)),
      issuer:profiles!receipts_issued_by_fkey(full_name)
    `)
    .eq("id", id)
    .maybeSingle();

  if (!r) notFound();

  const p = r.payments as unknown as { txn_no: number; kind: string; mode: string; txn_date: string; reference: string | null };
  const b = r.bookings as unknown as {
    booking_no: number;
    event_category: string;
    start_at: string;
    halls: { name: string } | null;
    customers: { full_name: string; phone: string; email: string | null };
  };
  const issuer = r.issuer as unknown as { full_name: string } | null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/admin/payments" className={btn.secondary}>Back to Payments</Link>
        <PrintReceiptButton />
      </div>

      <article className="rounded-lg border border-champagne bg-white p-8 print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-champagne pb-6">
          <div className="flex items-center gap-3">
            <Image src="/logo.jpg" alt="SMS Party Hall" width={56} height={56} className="h-14 w-14 rounded-md border border-champagne object-cover" />
            <div>
              <p className="font-heading text-2xl font-semibold text-royal">SMS Party Hall</p>
              <p className="mt-1 text-xs uppercase tracking-wider text-muted">
                {p.kind === "advance" ? "Advance Payment Receipt" : "Payment Receipt"}
              </p>
            </div>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold text-plum">{r.receipt_no}</p>
            <p className="text-xs text-muted">Issued {fmtDate(r.issued_at)}</p>
          </div>
        </header>

        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase text-muted">Customer</dt>
            <dd className="mt-0.5 font-medium">{b.customers.full_name}</dd>
            <dd className="text-xs text-muted">{b.customers.phone}{b.customers.email ? ` · ${b.customers.email}` : ""}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase text-muted">Booking & Event</dt>
            <dd className="mt-0.5 font-medium">Booking #{b.booking_no} · {b.event_category}</dd>
            <dd className="text-xs text-muted">{b.halls?.name} · Event date {fmtDate(b.start_at)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase text-muted">Transaction</dt>
            <dd className="mt-0.5">TXN-{p.txn_no} · {fmtDate(p.txn_date)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase text-muted">Payment Mode</dt>
            <dd className="mt-0.5 uppercase">{p.mode}{p.reference ? ` (${p.reference})` : ""}</dd>
          </div>
        </dl>

        <div className="mt-6 rounded-md border border-champagne/60 bg-ivory p-4 text-sm">
          <div className="flex justify-between py-1">
            <span className="text-muted">Total Agreed Booking Amount</span>
            <span className="money">{inr(Number(r.total_amount))}</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-muted">Previous Amount Received</span>
            <span className="money">{inr(Number(r.previous_received))}</span>
          </div>
          <div className="flex justify-between py-1 font-semibold text-success">
            <span>This Payment Received</span>
            <span className="money">{inr(Number(r.this_payment))}</span>
          </div>
          <div className="mt-2 flex justify-between border-t border-champagne pt-2 text-base font-semibold text-royal">
            <span>Remaining Balance</span>
            <span className="money">{inr(Number(r.remaining_balance))}</span>
          </div>
        </div>

        <footer className="mt-8 flex items-end justify-between border-t border-champagne/60 pt-4 text-xs text-muted">
          <div>
            <p>Authorised by: <b className="text-plum">{issuer?.full_name || "Staff"}</b></p>
            <p className="mt-1">Note: This is a payment acknowledgement receipt, not a GST tax invoice.</p>
          </div>
          <p className="font-heading text-sm text-royal">Thank you</p>
        </footer>
      </article>
    </div>
  );
}
