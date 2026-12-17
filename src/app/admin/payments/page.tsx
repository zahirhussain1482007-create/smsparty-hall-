import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, btn, fmtDate, inputCls, inr } from "@/components/ui";
import { PAYMENT_KINDS, PAYMENT_MODES } from "@/lib/constants";
import { recordPaymentAction } from "./actions";

export default async function PaymentsPage({ searchParams }: {
  searchParams: Promise<{ booking?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();

  const [bookingsRes, balancesRes, paymentsRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, booking_no, event_category, total_amount, customers(full_name)")
      .is("deleted_at", null)
      .neq("status", "cancelled")
      .order("booking_no", { ascending: false }),
    supabase.from("booking_balances").select("booking_id, pending_balance"),
    supabase
      .from("payments")
      .select("id, txn_no, kind, amount, mode, txn_date, reference, bookings(id, booking_no), customers(full_name), receipts(id, receipt_no)")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const pendingMap = new Map((balancesRes.data ?? []).map((b) => [b.booking_id, Number(b.pending_balance)]));

  return (
    <>
      <PageHeader
        title="Payments & Receipts"
        subtitle="Append-only transaction ledger. Pending balance is calculated by the database."
      />

      {sp.err && (
        <div role="alert" className="mb-4 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {sp.err}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Record Payment">
          {!bookingsRes.data?.length ? (
            <EmptyState
              title="No active bookings"
              hint="Create a booking before recording a payment."
              action={{ href: "/admin/bookings/new", label: "New Booking" }}
            />
          ) : (
            <form action={recordPaymentAction} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Booking *</label>
                <select name="booking_id" required defaultValue={sp.booking ?? ""} className={inputCls}>
                  <option value="" disabled>Select booking…</option>
                  {bookingsRes.data.map((b) => {
                    const cname = (b.customers as unknown as { full_name: string } | null)?.full_name ?? "";
                    const pend = pendingMap.get(b.id) ?? Number(b.total_amount);
                    return (
                      <option key={b.id} value={b.id}>
                        #{b.booking_no} {cname} ({b.event_category}) — Bal {inr(pend)}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Type *</label>
                  <select name="kind" defaultValue="advance" className={inputCls}>
                    {PAYMENT_KINDS.map((k) => <option key={k} value={k} className="capitalize">{k}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Mode *</label>
                  <select name="mode" defaultValue="upi" className={inputCls}>
                    {PAYMENT_MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Amount (₹) *</label>
                  <input name="amount" type="number" min={1} step="0.01" required className={inputCls} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Date *</label>
                  <input name="txn_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} className={inputCls} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Reference / UTR / Cheque #</label>
                <input name="reference" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Notes</label>
                <textarea name="notes" rows={2} className={inputCls} />
              </div>
              <button className={`${btn.primary} w-full`}>Record Payment & Issue Receipt</button>
            </form>
          )}
        </Card>

        <Card title="Recent Transactions" className="overflow-hidden !p-0 lg:col-span-2">
          {!paymentsRes.data?.length ? (
            <EmptyState title="No transactions yet" hint="Recorded advances, subsequent payments, and refunds will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-ivory text-xs uppercase tracking-wide text-muted">
                  <tr>
                    {["TXN", "Booking", "Customer", "Type", "Mode", "Date", "Amount", "Receipt"].map((h) => (
                      <th key={h} className="px-4 py-3 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-champagne/40">
                  {paymentsRes.data.map((p) => {
                    const b = p.bookings as unknown as { id: string; booking_no: number } | null;
                    const c = p.customers as unknown as { full_name: string } | null;
                    const rec = (p.receipts as unknown as { id: string; receipt_no: string }[] | null)?.[0];
                    return (
                      <tr key={p.id} className="hover:bg-ivory/60">
                        <td className="px-4 py-3 font-medium">TXN-{p.txn_no}</td>
                        <td className="px-4 py-3">
                          {b && <Link href={`/admin/bookings/${b.id}`} className="text-royal hover:underline">#{b.booking_no}</Link>}
                        </td>
                        <td className="px-4 py-3">{c?.full_name}</td>
                        <td className="px-4 py-3 capitalize">{p.kind}</td>
                        <td className="px-4 py-3 uppercase text-xs">{p.mode}</td>
                        <td className="px-4 py-3">{fmtDate(p.txn_date)}</td>
                        <td className="money px-4 py-3">{p.kind === "refund" ? "−" : ""}{inr(Number(p.amount))}</td>
                        <td className="px-4 py-3">
                          {rec ? (
                            <Link href={`/admin/receipts/${rec.id}`} className="text-xs font-medium text-royal hover:underline">
                              {rec.receipt_no}
                            </Link>
                          ) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
