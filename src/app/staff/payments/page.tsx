import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { ConsolidatedPaymentsTable } from "@/components/consolidated-payments-table";
import { buildConsolidatedPayments } from "@/lib/payments";
import { PAYMENT_MODES } from "@/lib/constants";
import { recordStaffPayment } from "./actions";

export default async function StaffPaymentsPage({ searchParams }: {
  searchParams: Promise<{ booking?: string; err?: string; ok?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();

  const [bookingsRes, balancesRes, paymentsRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, booking_no, event_category, start_at, total_amount, status, customers(full_name, phone)")
      .is("deleted_at", null)
      .neq("status", "cancelled")
      .order("start_at", { ascending: true }),
    supabase.from("booking_balances").select("booking_id, net_received, pending_balance"),
    supabase
      .from("payments")
      .select("id, txn_no, booking_id, kind, amount, mode, txn_date, reference, recorder:profiles!payments_recorded_by_fkey(full_name)")
      .order("txn_no", { ascending: true }),
  ]);

  const balMap = new Map(
    (balancesRes.data ?? []).map((b) => [b.booking_id, { net: Number(b.net_received), pending: Number(b.pending_balance) }]),
  );
  const advMap = new Map<string, number>();
  (paymentsRes.data ?? []).forEach((p) => {
    if (p.kind === "advance") {
      advMap.set(p.booking_id, (advMap.get(p.booking_id) ?? 0) + Number(p.amount));
    }
  });

  const pendingBookings = (bookingsRes.data ?? []).filter((b) => {
    const bal = balMap.get(b.id);
    return (bal?.pending ?? Number(b.total_amount)) > 0;
  });

  const consolidatedRows = buildConsolidatedPayments(
    (bookingsRes.data ?? []).map((b) => ({
      id: b.id,
      booking_no: b.booking_no,
      start_at: b.start_at,
      total_amount: Number(b.total_amount),
      customer_name: (b.customers as unknown as { full_name: string } | null)?.full_name ?? "—",
    })),
    (paymentsRes.data ?? []).map((p) => ({
      id: p.id,
      txn_no: p.txn_no,
      booking_id: p.booking_id,
      kind: p.kind,
      amount: Number(p.amount),
      mode: p.mode,
      txn_date: p.txn_date,
      reference: p.reference,
      recorded_by: (p.recorder as unknown as { full_name: string } | null)?.full_name || "Staff",
    })),
  );

  return (
    <>
      <PageHeader
        title="Pending Payments"
        subtitle="Record authorized customer payments. Every payment creates an immutable transaction record."
      />

      {sp.err && (
        <div role="alert" className="mb-4 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {sp.err}
        </div>
      )}
      {sp.ok && (
        <div className="mb-4 rounded-md border border-success/40 bg-success/10 p-3 text-sm text-success">
          Payment transaction recorded and receipt generated.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Record Payment Transaction">
          {!pendingBookings.length ? (
            <EmptyState title="No pending balances" hint="All active bookings are fully paid." />
          ) : (
            <form action={recordStaffPayment} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Booking *</label>
                <select name="booking_id" required defaultValue={sp.booking ?? ""} className={inputCls}>
                  <option value="" disabled>Select booking…</option>
                  {pendingBookings.map((b) => {
                    const cname = (b.customers as unknown as { full_name: string } | null)?.full_name ?? "";
                    const pend = balMap.get(b.id)?.pending ?? Number(b.total_amount);
                    return (
                      <option key={b.id} value={b.id}>
                        #{b.booking_no} {cname} — Due {inr(pend)}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Payment Type</label>
                  <select name="kind" defaultValue="subsequent" className={inputCls}>
                    <option value="advance">Advance</option>
                    <option value="subsequent">Subsequent</option>
                    <option value="final">Final</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Mode</label>
                  <select name="mode" defaultValue="upi" className={inputCls}>
                    {PAYMENT_MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Amount (₹) *</label>
                <input name="amount" type="number" min={1} step="0.01" required className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Reference / UTR (optional)</label>
                <input name="reference" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Notes (optional)</label>
                <textarea name="notes" rows={2} className={inputCls} />
              </div>
              <button className={`${btn.primary} w-full`}>Record Payment</button>
            </form>
          )}
        </Card>

        <Card title="Bookings with Pending Balance" className="overflow-hidden !p-0 lg:col-span-2">
          {!pendingBookings.length ? (
            <EmptyState title="No pending payments" hint="Bookings with remaining balances will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className={`${tableCls.table} min-w-[680px]`}>
                <thead className={tableCls.thead}>
                  <tr>
                    {["Booking", "Customer", "Event / Due Date", "Agreed", "Advance", "Received", "Remaining"].map((h) => (
                      <th key={h} className={tableCls.th}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  {pendingBookings.map((b) => {
                    const c = b.customers as unknown as { full_name: string; phone: string } | null;
                    const bal = balMap.get(b.id) ?? { net: 0, pending: Number(b.total_amount) };
                    const adv = advMap.get(b.id) ?? 0;
                    return (
                      <tr key={b.id} className={tableCls.tr}>
                        <td className={`${tableCls.td} font-medium text-royal`}>#{b.booking_no}</td>
                        <td className={tableCls.td}>
                          <p className="font-medium">{c?.full_name}</p>
                          <p className="text-xs text-muted">{c?.phone}</p>
                        </td>
                        <td className={`${tableCls.td} text-xs`}>
                          {b.event_category}
                          <span className="block text-muted">Due {fmtDate(b.start_at)}</span>
                        </td>
                        <td className={`${tableCls.td} money`}>{inr(Number(b.total_amount))}</td>
                        <td className={`${tableCls.td} money text-muted`}>{inr(adv)}</td>
                        <td className={`${tableCls.td} money text-success`}>{inr(bal.net)}</td>
                        <td className={`${tableCls.td} money font-bold`} style={{ color: "#DC2626" }}>{inr(bal.pending)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <Card title="Consolidated Payment History (One Row per Booking)" className="overflow-hidden !p-0">
          <div className="p-4">
            <ConsolidatedPaymentsTable rows={consolidatedRows} showControls />
          </div>
        </Card>
      </div>
    </>
  );
}
