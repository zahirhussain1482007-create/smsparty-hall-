import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { AdminPaymentsClient, type AdminBookingPaymentSummary, type PaymentTxnItem } from "./admin-payments-client";

export default async function AdminPaymentsPage({ searchParams }: {
  searchParams: Promise<{ booking?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();

  const [bookingsRes, paymentsRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, booking_no, event_category, start_at, created_at, total_amount, status, customers(full_name, phone), halls(name)")
      .is("deleted_at", null)
      .order("booking_no", { ascending: false }),
    supabase
      .from("payments")
      .select("id, txn_no, booking_id, kind, amount, mode, txn_date, reference, recorder:profiles!payments_recorded_by_fkey(full_name), receipts(id, receipt_no)")
      .order("txn_no", { ascending: true }),
  ]);

  const payByBooking = new Map<string, PaymentTxnItem[]>();
  (paymentsRes.data ?? []).forEach((p) => {
    const rec = (p.receipts as unknown as { id: string; receipt_no: string }[] | null)?.[0];
    const item: PaymentTxnItem = {
      id: p.id,
      txn_no: p.txn_no,
      kind: p.kind,
      amount: Number(p.amount),
      mode: p.mode,
      txn_date: p.txn_date,
      reference: p.reference,
      recorded_by: (p.recorder as unknown as { full_name: string } | null)?.full_name || "Staff",
      receipt_id: rec?.id ?? null,
      receipt_no: rec?.receipt_no ?? null,
    };
    const arr = payByBooking.get(p.booking_id);
    if (arr) arr.push(item);
    else payByBooking.set(p.booking_id, [item]);
  });

  const summaries: AdminBookingPaymentSummary[] = (bookingsRes.data ?? []).map((b) => {
    const c = b.customers as unknown as { full_name: string; phone: string } | null;
    const h = b.halls as unknown as { name: string } | null;
    const items = payByBooking.get(b.id) ?? [];

    const advance_received = items
      .filter((i) => i.kind === "advance")
      .reduce((s, i) => s + i.amount, 0);
    const subsequent_received = items
      .filter((i) => i.kind === "subsequent" || i.kind === "final" || i.kind === "adjustment")
      .reduce((s, i) => s + i.amount, 0);
    const total_paid = items.reduce(
      (s, i) => s + (i.kind === "refund" ? -i.amount : i.amount),
      0,
    );
    const total_amount = Number(b.total_amount);
    const balance = total_amount - total_paid;
    const payment_status: AdminBookingPaymentSummary["payment_status"] =
      balance > 0 ? "Pending" : balance === 0 ? "Fully Paid" : "Overpaid – Admin Review";

    const firstTxnNo = items[0]?.txn_no;

    return {
      booking_id: b.id,
      booking_no: b.booking_no,
      txn_id: firstTxnNo != null ? `TXN-${firstTxnNo}` : `BK-${b.booking_no}`,
      customer_name: c?.full_name ?? "—",
      customer_phone: c?.phone ?? "—",
      hall_name: h?.name ?? "—",
      event_category: b.event_category,
      event_date: b.start_at,
      booking_date: (b.created_at ?? b.start_at).slice(0, 10),
      booking_status: b.status,
      total_amount,
      advance_received,
      subsequent_received,
      total_paid,
      balance,
      payment_status,
      items,
    };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & Pending Balances"
        subtitle="Search for a customer or Transaction ID to view booking details, record payments, and inspect consolidated payment history."
      />
      <AdminPaymentsClient bookings={summaries} initialBookingId={sp.booking} />
    </div>
  );
}
