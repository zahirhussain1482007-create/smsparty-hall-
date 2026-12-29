import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, Metric, PageHeader, btn, inputCls, inr, tableCls } from "@/components/ui";
import { VENDOR_CATEGORIES } from "@/lib/constants";
import { createVendor, deleteOrDeactivateVendor, saveVendorAgreement, toggleVendorActive } from "./actions";

export const dynamic = "force-dynamic";

export default async function VendorsPage({ searchParams }: {
  searchParams: Promise<{ vendor?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();

  const [vendorsRes, agreementsRes, bookingsRes, assignRes] = await Promise.all([
    supabase.from("vendors").select("*").is("deleted_at", null).order("name"),
    supabase
      .from("vendor_agreements")
      .select("*, vendors(name, category), bookings(booking_no), customers(full_name)")
      .order("created_at", { ascending: false }),
    supabase
      .from("bookings")
      .select("id, booking_no, customers(full_name)")
      .is("deleted_at", null)
      .neq("status", "cancelled")
      .order("booking_no", { ascending: false }),
    supabase.from("vendor_assignments").select("vendor_id, booking_id"),
  ]);

  const vendors = vendorsRes.data ?? [];
  const agreements = agreementsRes.data ?? [];
  const selectedVendorId = sp.vendor || "";
  const visibleAgreements = selectedVendorId
    ? agreements.filter((a) => a.vendor_id === selectedVendorId)
    : agreements;

  const vendorStats = new Map<string, { bookings: Set<string>; agreed: number; commission: number }>();
  for (const a of agreements) {
    const cur = vendorStats.get(a.vendor_id) ?? { bookings: new Set<string>(), agreed: 0, commission: 0 };
    cur.bookings.add(a.booking_id);
    cur.agreed += Number(a.agreed_vendor_amount || 0);
    cur.commission += Number(a.commission_amount || 0);
    vendorStats.set(a.vendor_id, cur);
  }
  for (const asg of assignRes.data ?? []) {
    const cur = vendorStats.get(asg.vendor_id) ?? { bookings: new Set<string>(), agreed: 0, commission: 0 };
    cur.bookings.add(asg.booking_id);
    vendorStats.set(asg.vendor_id, cur);
  }

  const totalAgreedAmount = visibleAgreements.reduce((s, a) => s + Number(a.agreed_vendor_amount), 0);
  const totalCommissionAmount = visibleAgreements.reduce((s, a) => s + Number(a.commission_amount), 0);
  const totalAmountPaid = visibleAgreements.reduce((s, a) => s + Number(a.vendor_paid_amount), 0);
  const totalCommissionReceived = visibleAgreements.reduce((s, a) => s + Number(a.commission_received_amount), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendors & Financial Management"
        subtitle="Register vendors once, click any vendor for their individual profile, and manage agreed amounts, commissions, and payment history."
      />

      {/* Vendor Financial Overview (No Net Payable) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Total Agreed Amount" value={inr(totalAgreedAmount)} />
        <Metric label="Total Commission Amount" value={inr(totalCommissionAmount)} />
        <Metric label="Total Amount Paid" value={inr(totalAmountPaid)} />
        <Metric label="Total Commission Received" value={inr(totalCommissionReceived)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Register New Vendor">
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
            <textarea name="notes" rows={2} placeholder="Internal notes" className={inputCls} />
            <button className={`${btn.primary} w-full`}>Save Vendor</button>
          </form>
        </Card>

        <Card title="Registered Vendors (Select to Filter Financials)" className="overflow-hidden !p-0 lg:col-span-2">
          {!vendors.length ? (
            <EmptyState title="No vendors yet" hint="Register decoration, photography, catering, or lighting partners on the left." />
          ) : (
            <div className="overflow-x-auto">
              <table className={`${tableCls.table} min-w-[740px]`}>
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
                          <div className="inline-flex items-center gap-2">
                            <Link href={`/admin/vendors/${v.id}`} className={`${btn.royal} py-1 text-xs`}>
                              View Details
                            </Link>
                            <form action={deleteOrDeactivateVendor.bind(null, v.id)}>
                              <button className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50">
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

      {/* Add New Vendor Financial Agreement */}
      <Card title="Record / Link Vendor Financial Agreement">
        {!vendors.length || !bookingsRes.data?.length ? (
          <EmptyState title="Vendors and bookings required" hint="Once bookings and vendors exist, record agreed vendor amounts and commissions here." />
        ) : (
          <form action={saveVendorAgreement} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <select name="vendor_id" required defaultValue={selectedVendorId} className={inputCls}>
              <option value="" disabled>Select Vendor *</option>
              {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <select name="booking_id" required className={inputCls}>
              <option value="" disabled>Select Booking *</option>
              {bookingsRes.data.map((b) => (
                <option key={b.id} value={b.id}>
                  #{b.booking_no} {(b.customers as unknown as { full_name: string } | null)?.full_name}
                </option>
              ))}
            </select>
            <input name="agreed_vendor_amount" type="number" min={0} placeholder="Agreed Vendor ₹" required className={inputCls} />
            <input name="commission_amount" type="number" min={0} placeholder="Commission ₹" className={inputCls} />
            <input name="commission_pct" type="number" step="0.1" min={0} max={100} placeholder="Or Comm %" className={inputCls} />
            <button className={btn.primary}>Save Agreement</button>
          </form>
        )}
      </Card>

      {/* Individual Vendor Agreements & Settlements */}
      <Card title="Vendor Booking Agreements & Settlements">
        {!visibleAgreements.length ? (
          <EmptyState title="No vendor agreements yet" hint="Vendors selected during booking or linked above will appear here." />
        ) : (
          <div className="space-y-4">
            {visibleAgreements.map((a) => {
              const v = a.vendors as unknown as { name: string; category: string } | null;
              const b = a.bookings as unknown as { booking_no: number } | null;
              const c = a.customers as unknown as { full_name: string } | null;
              return (
                <form key={`${a.id}-${a.updated_at ?? ""}-${a.agreed_vendor_amount}-${a.commission_amount}-${a.vendor_paid_amount}-${a.commission_received_amount}`} action={saveVendorAgreement} className="rounded-xl border border-champagne/60 bg-ivory/40 p-4">
                  <input type="hidden" name="id" value={a.id} />
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-champagne/40 pb-2">
                    <div>
                      <p className="font-heading text-base font-semibold text-plum">
                        {v?.name} <span className="text-xs font-normal capitalize text-muted">({v?.category.replace("_", " ")})</span>
                      </p>
                      <p className="text-xs text-muted">
                        Customer: <b>{c?.full_name}</b> · Booking <b>#{b?.booking_no}</b>
                      </p>
                    </div>
                    <div className="flex gap-4 text-xs">
                      <span>Agreed: <b className="money">{inr(Number(a.agreed_vendor_amount))}</b></span>
                      <span>Commission: <b className="money text-royal">{inr(Number(a.commission_amount))}</b></span>
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-4 lg:grid-cols-7">
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Agreed Vendor ₹</label>
                      <input name="agreed_vendor_amount" type="number" min={0} defaultValue={a.agreed_vendor_amount} className={`${inputCls} py-1 text-xs`} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Commission ₹</label>
                      <input name="commission_amount" type="number" min={0} defaultValue={a.commission_amount} className={`${inputCls} py-1 text-xs`} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Vendor Paid ₹</label>
                      <input name="vendor_paid_amount" type="number" min={0} defaultValue={a.vendor_paid_amount} className={`${inputCls} py-1 text-xs`} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Comm. Received ₹</label>
                      <input name="commission_received_amount" type="number" min={0} defaultValue={a.commission_received_amount} className={`${inputCls} py-1 text-xs`} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Vendor Pay Status</label>
                      <select name="payment_status" defaultValue={a.payment_status} className={`${inputCls} py-1 text-xs`}>
                        <option value="pending">Pending</option>
                        <option value="partially_paid">Partially Paid</option>
                        <option value="paid">Paid</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted">Comm. Status</label>
                      <select name="commission_status" defaultValue={a.commission_status} className={`${inputCls} py-1 text-xs`}>
                        <option value="pending">Pending</option>
                        <option value="partially_received">Partially Received</option>
                        <option value="received">Received</option>
                        <option value="disputed">Disputed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <button className={`${btn.royal} w-full py-1.5 text-xs`}>Update</button>
                    </div>
                  </div>
                </form>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
