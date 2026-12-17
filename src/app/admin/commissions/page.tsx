import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, btn, inputCls, inr } from "@/components/ui";
import { COMMISSION_STATUSES, PAYMENT_MODES } from "@/lib/constants";
import { recordCommissionPayment, updateCommission } from "../vendors/actions";

export default async function CommissionsPage() {
  const supabase = await createClient();

  const [commsRes, paysRes] = await Promise.all([
    supabase
      .from("vendor_commissions")
      .select(`
        *,
        vendor_referrals(
          category,
          bookings(booking_no),
          customers(full_name),
          vendors(name)
        )
      `)
      .order("created_at", { ascending: false }),
    supabase.from("vendor_commission_payments").select("commission_id, amount"),
  ]);

  const paidMap = new Map<string, number>();
  (paysRes.data ?? []).forEach((p) => paidMap.set(p.commission_id, (paidMap.get(p.commission_id) ?? 0) + Number(p.amount)));

  return (
    <>
      <PageHeader
        title="Vendor Commissions"
        subtitle="Expected commission is tracked separately from actual collected revenue."
      />
      {!commsRes.data?.length ? (
        <Card>
          <EmptyState
            title="No commission records yet"
            hint="Create a vendor referral first to track deal amounts, agreed commissions, and collections."
            action={{ href: "/admin/referrals", label: "Go to Referrals" }}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {commsRes.data.map((c) => {
            const ref = c.vendor_referrals as unknown as {
              category: string;
              bookings: { booking_no: number } | null;
              customers: { full_name: string } | null;
              vendors: { name: string } | null;
            } | null;
            const paid = paidMap.get(c.id) ?? 0;
            const expected = Number(c.expected_amount ?? 0);
            const pending = Math.max(expected - paid, 0);

            return (
              <Card key={c.id}>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-champagne/40 pb-3">
                  <div>
                    <p className="font-heading text-lg font-semibold">
                      {ref?.vendors?.name} — Booking #{ref?.bookings?.booking_no} ({ref?.customers?.full_name})
                    </p>
                    <p className="text-xs capitalize text-muted">
                      Service: {ref?.category.replace("_", " ")} · Status: <b>{c.status.replace("_", " ")}</b>
                    </p>
                  </div>
                  <div className="flex gap-6 text-sm">
                    <div>
                      <p className="text-xs text-muted">Expected</p>
                      <p className="money">{inr(expected)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted">Received</p>
                      <p className="money text-success">{inr(paid)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted">Pending</p>
                      <p className="money text-royal">{inr(pending)}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <form action={updateCommission} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <input type="hidden" name="id" value={c.id} />
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Verified Deal (₹)</label>
                      <input name="deal_amount" type="number" min={0} defaultValue={c.deal_amount ?? ""} className={`${inputCls} py-1 text-xs`} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Type</label>
                      <select name="commission_type" defaultValue={c.commission_type} className={`${inputCls} py-1 text-xs`}>
                        <option value="percentage">%</option>
                        <option value="fixed">Fixed ₹</option>
                        <option value="none">None</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Rate % / Fixed ₹</label>
                      <div className="flex gap-1">
                        <input name="agreed_rate" type="number" step="0.1" placeholder="%" defaultValue={c.agreed_rate ?? ""} className={`${inputCls} py-1 text-xs`} />
                        <input name="agreed_fixed" type="number" placeholder="₹" defaultValue={c.agreed_fixed ?? ""} className={`${inputCls} py-1 text-xs`} />
                      </div>
                    </div>
                    <div className="col-span-2">
                      <label className="mb-1 block text-[11px] text-muted">Status</label>
                      <select name="status" defaultValue={c.status} className={`${inputCls} py-1 text-xs`}>
                        {COMMISSION_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </div>
                    <div className="flex items-end">
                      <button className={`${btn.secondary} w-full py-1 text-xs`}>Update Agreement</button>
                    </div>
                  </form>

                  <form action={recordCommissionPayment} className="grid grid-cols-2 gap-2 rounded-md bg-ivory p-3 sm:grid-cols-4">
                    <input type="hidden" name="commission_id" value={c.id} />
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Received (₹) *</label>
                      <input name="amount" type="number" min={1} step="0.01" required className={`${inputCls} py-1 text-xs`} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Mode</label>
                      <select name="mode" defaultValue="upi" className={`${inputCls} py-1 text-xs`}>
                        {PAYMENT_MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Date</label>
                      <input name="received_on" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className={`${inputCls} py-1 text-xs`} />
                    </div>
                    <div className="flex items-end">
                      <button className={`${btn.primary} w-full py-1 text-xs`}>Record Receipt</button>
                    </div>
                  </form>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
