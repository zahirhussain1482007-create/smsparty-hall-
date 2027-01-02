import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, Metric, PageHeader, btn, inputCls, inr, tableCls } from "@/components/ui";
import { VENDOR_CATEGORIES } from "@/lib/constants";
import { deleteOrDeactivateVendor, toggleVendorActive } from "./actions";

export const dynamic = "force-dynamic";

export default async function VendorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; status?: string; from?: string; to?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const category = (sp.category ?? "").trim();
  const status = (sp.status ?? "").trim();
  const from = (sp.from ?? "").trim();
  const to = (sp.to ?? "").trim();
  const supabase = await createClient();

  const [vendorsRes, agreementsRes, assignRes, refRes, commPayRes] = await Promise.all([
    supabase.from("vendors").select("id, name, category, phone, is_active").is("deleted_at", null).order("name"),
    supabase
      .from("vendor_agreements")
      .select("vendor_id, booking_id, agreed_vendor_amount, commission_amount, vendor_paid_amount, commission_received_amount"),
    supabase.from("vendor_assignments").select("vendor_id, booking_id"),
    supabase
      .from("vendor_referrals")
      .select("vendor_id, booking_id, vendor_commissions(deal_amount, expected_amount)"),
    supabase
      .from("vendor_commission_payments")
      .select("amount, vendor_commissions(vendor_referrals(vendor_id))"),
  ]);

  const allVendors = vendorsRes.data ?? [];
  const vendors = allVendors.filter((v) => {
    if (q && !v.name.toLowerCase().includes(q) && !(v.phone ?? "").toLowerCase().includes(q)) return false;
    if (category && v.category !== category) return false;
    if (status === "active" && !v.is_active) return false;
    if (status === "inactive" && v.is_active) return false;
    return true;
  });
  const agreements = (agreementsRes.error ? [] : (agreementsRes.data ?? []));

  const vendorStats = new Map<string, { bookings: Set<string>; agreed: number; commission: number }>();
  const agKeySet = new Set<string>();

  for (const a of agreements) {
    agKeySet.add(`${a.vendor_id}:${a.booking_id}`);
    const cur = vendorStats.get(a.vendor_id) ?? { bookings: new Set<string>(), agreed: 0, commission: 0 };
    cur.bookings.add(a.booking_id);
    cur.agreed += Number(a.agreed_vendor_amount || 0);
    cur.commission += Number(a.commission_amount || 0);
    vendorStats.set(a.vendor_id, cur);
  }

  for (const r of refRes.data ?? []) {
    const cur = vendorStats.get(r.vendor_id) ?? { bookings: new Set<string>(), agreed: 0, commission: 0 };
    cur.bookings.add(r.booking_id);
    if (!agKeySet.has(`${r.vendor_id}:${r.booking_id}`)) {
      const comms = (r.vendor_commissions as unknown as { deal_amount: number | null; expected_amount: number | null }[] | null) ?? [];
      for (const c of comms) {
        cur.agreed += Number(c.deal_amount || 0);
        cur.commission += Number(c.expected_amount || 0);
      }
    }
    vendorStats.set(r.vendor_id, cur);
  }

  for (const asg of assignRes.data ?? []) {
    const cur = vendorStats.get(asg.vendor_id) ?? { bookings: new Set<string>(), agreed: 0, commission: 0 };
    cur.bookings.add(asg.booking_id);
    vendorStats.set(asg.vendor_id, cur);
  }

  const totalAgreedAmount = Array.from(vendorStats.values()).reduce((s, v) => s + v.agreed, 0);
  const totalCommissionAmount = Array.from(vendorStats.values()).reduce((s, v) => s + v.commission, 0);
  const totalAmountPaid = agreements.reduce((s, a) => s + Number(a.vendor_paid_amount || 0), 0);
  const totalCommissionReceived =
    agreements.length > 0
      ? agreements.reduce((s, a) => s + Number(a.commission_received_amount || 0), 0)
      : (commPayRes.data ?? []).reduce((s, p) => s + Number(p.amount || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendor Management"
        subtitle="Click any vendor to view linked customer details, booking-wise agreed amounts, commissions, and payment history."
        action={
          <Link href="/admin/vendors/new" className={btn.primary}>
            <Plus className="h-4 w-4" />
            Add Vendor
          </Link>
        }
      />

      {/* Vendor Financial Overview (No Net Payable) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Total Agreed Amount" value={inr(totalAgreedAmount)} />
        <Metric label="Total Commission Amount" value={inr(totalCommissionAmount)} />
        <Metric label="Total Amount Paid" value={inr(totalAmountPaid)} />
        <Metric label="Total Commission Received" value={inr(totalCommissionReceived)} />
      </div>

      {/* Search & Filters */}
      <form className="flex flex-wrap items-end gap-2.5 rounded-xl border border-champagne/60 bg-white/90 p-4 shadow-xs">
        <div className="relative min-w-[200px] flex-1">
          <label className="mb-1 block text-[11px] font-medium text-muted">Search Vendor Name or Phone</label>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Search vendor name or phone..." className={`${inputCls} pl-9`} />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Category</label>
          <select name="category" defaultValue={category} className={`${inputCls} w-auto`}>
            <option value="">All Categories</option>
            {VENDOR_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Status</label>
          <select name="status" defaultValue={status} className={`${inputCls} w-auto`}>
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">From Date</label>
          <input type="date" name="from" defaultValue={from} className={`${inputCls} w-auto`} />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">To Date</label>
          <input type="date" name="to" defaultValue={to} className={`${inputCls} w-auto`} />
        </div>
        <button type="submit" className={btn.royal}>Filter</button>
        {(q || category || status || from || to) && (
          <Link href="/admin/vendors" className={btn.secondary}>Reset</Link>
        )}
      </form>

      {/* Registered Vendors Only */}
      <Card title="Registered Vendors" className="overflow-hidden !p-0">
        {!vendors.length ? (
          <EmptyState
            title="No vendors yet"
            hint="Click Add Vendor above to register decoration, photography, catering, or lighting partners."
            action={{ href: "/admin/vendors/new", label: "Add Vendor" }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className={`${tableCls.table} min-w-[840px]`}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Vendor Name</th>
                  <th className={tableCls.th}>Category</th>
                  <th className={`${tableCls.th} text-right`}>Bookings</th>
                  <th className={`${tableCls.th} text-right`}>Total Agreed</th>
                  <th className={`${tableCls.th} text-right`}>Total Commission</th>
                  <th className={tableCls.th}>Status</th>
                  <th className={`${tableCls.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {vendors.map((v) => {
                  const st = vendorStats.get(v.id);
                  return (
                    <tr key={v.id} className={tableCls.tr}>
                      <td className={`${tableCls.td} font-medium text-plum`}>
                        <Link href={`/admin/vendors/${v.id}`} className="text-royal underline hover:text-plum">
                          {v.name}
                        </Link>
                        {v.phone && <span className="block text-xs text-muted">{v.phone}</span>}
                      </td>
                      <td className={`${tableCls.td} capitalize`}>{v.category.replace("_", " ")}</td>
                      <td className={`${tableCls.td} text-right font-medium`}>{st?.bookings.size ?? 0}</td>
                      <td className={`${tableCls.td} money text-right font-semibold text-plum`}>
                        {inr(st?.agreed ?? 0)}
                      </td>
                      <td className={`${tableCls.td} money text-right font-semibold text-royal`}>
                        {inr(st?.commission ?? 0)}
                      </td>
                      <td className={tableCls.td}>
                        <form action={toggleVendorActive.bind(null, v.id, v.is_active)}>
                          <button className={v.is_active ? "rounded-full bg-success/15 px-2.5 py-0.5 text-xs text-success" : "rounded-full bg-plum/10 px-2.5 py-0.5 text-xs text-muted"}>
                            {v.is_active ? "Active" : "Inactive"}
                          </button>
                        </form>
                      </td>
                      <td className={`${tableCls.td} text-right`}>
                        <div className="inline-flex flex-nowrap items-center justify-end gap-2 whitespace-nowrap">
                          <Link
                            href={`/admin/vendors/${v.id}`}
                            className="inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[#302039] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#50365F]"
                          >
                            View Details
                          </Link>
                          <form action={deleteOrDeactivateVendor.bind(null, v.id)} className="inline-flex shrink-0">
                            <button className="inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 transition-colors hover:bg-red-50">
                              {(st?.bookings.size ?? 0) > 0 ? "Deactivate" : "Delete"}
                            </button>
                          </form>
                        </div>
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
  );
}
