import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, btn, inputCls, inr } from "@/components/ui";
import { VENDOR_CATEGORIES } from "@/lib/constants";
import { createVendor, toggleVendorActive } from "./actions";

export default async function VendorsPage() {
  const supabase = await createClient();
  const [vendorsRes, refsRes, commsRes, commPaysRes] = await Promise.all([
    supabase.from("vendors").select("*").is("deleted_at", null).order("name"),
    supabase.from("vendor_referrals").select("id, vendor_id"),
    supabase.from("vendor_commissions").select("id, referral_id, expected_amount, status"),
    supabase.from("vendor_commission_payments").select("commission_id, amount"),
  ]);

  const refVendor = new Map((refsRes.data ?? []).map((r) => [r.id, r.vendor_id]));
  const refCount = new Map<string, number>();
  (refsRes.data ?? []).forEach((r) => refCount.set(r.vendor_id, (refCount.get(r.vendor_id) ?? 0) + 1));

  const paidByComm = new Map<string, number>();
  (commPaysRes.data ?? []).forEach((p) => paidByComm.set(p.commission_id, (paidByComm.get(p.commission_id) ?? 0) + Number(p.amount)));

  const earnedByVendor = new Map<string, number>();
  const pendingByVendor = new Map<string, number>();
  (commsRes.data ?? []).forEach((c) => {
    const vid = refVendor.get(c.referral_id);
    if (!vid || c.status === "cancelled") return;
    const paid = paidByComm.get(c.id) ?? 0;
    const exp = Number(c.expected_amount ?? 0);
    earnedByVendor.set(vid, (earnedByVendor.get(vid) ?? 0) + paid);
    pendingByVendor.set(vid, (pendingByVendor.get(vid) ?? 0) + Math.max(exp - paid, 0));
  });

  return (
    <>
      <PageHeader title="Vendors" subtitle="External service partners and commission agreements." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Add Vendor">
          <form action={createVendor} className="space-y-3">
            <input name="name" placeholder="Vendor / business name *" required className={inputCls} />
            <select name="category" required className={inputCls}>
              {VENDOR_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <input name="contact_person" placeholder="Contact person" className={inputCls} />
            <div className="grid grid-cols-2 gap-2">
              <input name="phone" placeholder="Phone" className={inputCls} />
              <input name="email" type="email" placeholder="Email" className={inputCls} />
            </div>
            <input name="address" placeholder="Address" className={inputCls} />
            <div className="grid grid-cols-3 gap-2">
              <select name="commission_type" defaultValue="percentage" className={inputCls}>
                <option value="percentage">% Rate</option>
                <option value="fixed">Fixed ₹</option>
                <option value="none">None</option>
              </select>
              <input name="commission_rate" type="number" step="0.1" min={0} max={100} placeholder="Rate %" className={inputCls} />
              <input name="commission_fixed" type="number" min={0} placeholder="Fixed ₹" className={inputCls} />
            </div>
            <input name="commission_agreement" placeholder="Agreement terms" className={inputCls} />
            <textarea name="notes" rows={2} placeholder="Internal notes" className={inputCls} />
            <button className={`${btn.primary} w-full`}>Save Vendor</button>
          </form>
        </Card>

        <Card title="Registered Vendors" className="overflow-hidden !p-0 lg:col-span-2">
          {!vendorsRes.data?.length ? (
            <EmptyState title="No vendors yet" hint="Add decoration, photography, catering, or lighting partners on the left." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-ivory text-xs uppercase tracking-wide text-muted">
                  <tr>
                    {["Vendor", "Category", "Contact", "Referrals", "Earned", "Pending", "Status"].map((h) => (
                      <th key={h} className="px-4 py-3 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-champagne/40">
                  {vendorsRes.data.map((v) => (
                    <tr key={v.id} className="hover:bg-ivory/60">
                      <td className="px-4 py-3 font-medium">{v.name}</td>
                      <td className="px-4 py-3 capitalize">{v.category.replace("_", " ")}</td>
                      <td className="px-4 py-3 text-xs">
                        {v.contact_person || "—"}
                        {v.phone && <span className="block text-muted">{v.phone}</span>}
                      </td>
                      <td className="px-4 py-3">{refCount.get(v.id) ?? 0}</td>
                      <td className="money px-4 py-3 text-success">{inr(earnedByVendor.get(v.id) ?? 0)}</td>
                      <td className="money px-4 py-3">{inr(pendingByVendor.get(v.id) ?? 0)}</td>
                      <td className="px-4 py-3">
                        <form action={toggleVendorActive.bind(null, v.id, v.is_active)}>
                          <button className={v.is_active ? "rounded-full bg-success/15 px-2.5 py-0.5 text-xs text-success" : "rounded-full bg-plum/10 px-2.5 py-0.5 text-xs text-muted"}>
                            {v.is_active ? "Active" : "Inactive"}
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
