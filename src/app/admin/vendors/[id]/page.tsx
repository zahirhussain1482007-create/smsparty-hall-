import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, Metric, PageHeader, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { PAYMENT_MODES, VENDOR_CATEGORIES } from "@/lib/constants";
import {
  deleteOrDeactivateVendor,
  recordVendorTransaction,
  saveVendorAgreement,
  toggleVendorActive,
  updateVendorProfile,
} from "../actions";

export const dynamic = "force-dynamic";

export default async function VendorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const [vendorRes, assignRes] = await Promise.all([
    supabase.from("vendors").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase
      .from("vendor_assignments")
      .select("booking_id, bookings(customer_id)")
      .eq("vendor_id", id),
  ]);

  const vendor = vendorRes.data;
  if (!vendor) notFound();

  // Auto-ensure every assigned booking has a vendor_agreements entry
  const assignedList = assignRes.data ?? [];
  if (assignedList.length > 0) {
    const { data: existingAgs } = await supabase
      .from("vendor_agreements")
      .select("booking_id")
      .eq("vendor_id", id);
    const existingSet = new Set((existingAgs ?? []).map((e) => e.booking_id));
    const missing = assignedList.filter((a) => !existingSet.has(a.booking_id));
    for (const m of missing) {
      const cid = (m.bookings as unknown as { customer_id: string } | null)?.customer_id;
      if (!cid) continue;
      await supabase.from("vendor_agreements").upsert(
        {
          vendor_id: id,
          booking_id: m.booking_id,
          customer_id: cid,
          service_category: vendor.category,
        },
        { onConflict: "vendor_id,booking_id", ignoreDuplicates: true },
      );
    }
  }

  const [agreementsRes, txnsRes, auditRes] = await Promise.all([
    supabase
      .from("vendor_agreements")
      .select("*, bookings(id, booking_no, event_category, start_at, status, halls(name), customers(id, full_name, phone, email))")
      .eq("vendor_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("vendor_payment_transactions")
      .select("*, bookings(booking_no, event_category)")
      .eq("vendor_id", id)
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("expense_audit_logs")
      .select("id, action, old_data, new_data, created_at")
      .eq("entity_table", "vendor_agreements")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const agreements = agreementsRes.data ?? [];
  const txns = txnsRes.error ? [] : (txnsRes.data ?? []);
  const vendorPayments = txns.filter((t) => t.kind === "vendor_payment");
  const commissionReceipts = txns.filter((t) => t.kind === "commission_receipt");

  const agreementIds = new Set(agreements.map((a) => a.id));
  const agreementAudits = (auditRes.data ?? []).filter((a) => {
    const nd = a.new_data as { vendor_id?: string } | null;
    return nd?.vendor_id === id || (a.old_data && agreementIds.has(a.id));
  });

  const totalAgreedAmount = agreements.reduce((s, a) => s + Number(a.agreed_vendor_amount || 0), 0);
  const totalCommissionAmount = agreements.reduce((s, a) => s + Number(a.commission_amount || 0), 0);
  const totalAmountPaid = agreements.reduce((s, a) => s + Number(a.vendor_paid_amount || 0), 0);
  const totalCommissionReceived = agreements.reduce((s, a) => s + Number(a.commission_received_amount || 0), 0);
  const pendingCommissionCollection = Math.max(totalCommissionAmount - totalCommissionReceived, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={vendor.name}
        subtitle={`${vendor.category.replace("_", " ").toUpperCase()} · ${vendor.phone || "No phone"} · ${vendor.is_active ? "Active" : "Inactive"}`}
        action={
          <div className="flex flex-wrap gap-2">
            <form action={toggleVendorActive.bind(null, vendor.id, vendor.is_active)}>
              <button className={btn.secondary}>
                {vendor.is_active ? "Deactivate" : "Activate"}
              </button>
            </form>
            <form
              action={async () => {
                "use server";
                await deleteOrDeactivateVendor(id);
                redirect("/admin/vendors");
              }}
            >
              <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50">
                {agreements.length > 0 ? "Archive / Deactivate" : "Delete Vendor"}
              </button>
            </form>
            <Link href="/admin/vendors" className={btn.royal}>
              Back to Vendors
            </Link>
          </div>
        }
      />

      {/* Section 1: Overview & Financial Summary Cards (No Net Payable) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric label="Total Agreed Amount" value={inr(totalAgreedAmount)} />
        <Metric label="Total Commission Amount" value={inr(totalCommissionAmount)} />
        <Metric label="Total Amount Paid" value={inr(totalAmountPaid)} />
        <Metric label="Total Commission Received" value={inr(totalCommissionReceived)} />
      </div>

      <Card title="1. Overview — Vendor Information">
        <form key={`${vendor.id}-${vendor.name}-${vendor.category}-${vendor.phone ?? ""}`} action={updateVendorProfile} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <input type="hidden" name="id" value={vendor.id} />
          <div>
            <label className="mb-1 block text-xs text-muted">Vendor Name *</label>
            <input name="name" required defaultValue={vendor.name} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Vendor Category *</label>
            <select name="category" required defaultValue={vendor.category} className={inputCls}>
              {VENDOR_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Contact Number</label>
            <input name="phone" defaultValue={vendor.phone ?? ""} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Contact Person</label>
            <input name="contact_person" defaultValue={vendor.contact_person ?? ""} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Address (optional)</label>
            <input name="address" defaultValue={vendor.address ?? ""} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Status</label>
            <div className="rounded-lg border border-champagne/40 bg-ivory px-3 py-2 text-sm font-semibold text-plum">
              {vendor.is_active ? "Active" : "Inactive"} ({agreements.length} Bookings)
            </div>
          </div>
          <div className="flex items-end sm:col-span-2">
            <button className={`${btn.royal} w-full`}>Save Vendor Info</button>
          </div>
        </form>
      </Card>

      {/* Section 2: Booking Listings (with Customer Details & Manual Amount/Commission Entry) */}
      <Card title="2. Booking Listings — Customer Details & Manual Amount Entry" className="overflow-hidden !p-0">
        {!agreements.length ? (
          <EmptyState title="No bookings linked to this vendor yet" hint="Select this vendor when creating or editing a booking in the Booking Calendar." />
        ) : (
          <div className={tableCls.wrap}>
            <table className={`${tableCls.table} min-w-[880px]`}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Booking ID</th>
                  <th className={tableCls.th}>Customer Details</th>
                  <th className={tableCls.th}>Event &amp; Date</th>
                  <th className={tableCls.th}>Total Agreed Amount (₹)</th>
                  <th className={tableCls.th}>Commission Amount (₹)</th>
                  <th className={`${tableCls.th} text-right`}>Save</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {agreements.map((a) => {
                  const b = a.bookings as unknown as {
                    id: string;
                    booking_no: number;
                    event_category: string;
                    start_at: string;
                    halls: { name: string } | null;
                    customers: { id: string; full_name: string; phone: string; email: string | null } | null;
                  } | null;
                  const cust = b?.customers;
                  const formId = `listing-form-${a.id}`;
                  return (
                    <tr key={`${a.id}-${a.updated_at ?? ""}-${a.agreed_vendor_amount}-${a.commission_amount}`} className={tableCls.tr}>
                      <td className={`${tableCls.td} font-semibold text-plum`}>
                        {b ? (
                          <Link href={`/admin/bookings/${b.id}`} className="text-royal underline">
                            SMS{String(b.booking_no).padStart(3, "0")}
                          </Link>
                        ) : "—"}
                      </td>
                      <td className={tableCls.td}>
                        {cust ? (
                          <div>
                            <Link href={`/admin/customers/${cust.id}`} className="font-semibold text-plum underline hover:text-royal">
                              {cust.full_name}
                            </Link>
                            <div className="text-xs text-muted">{cust.phone}</div>
                            {cust.email && <div className="text-[11px] text-muted">{cust.email}</div>}
                          </div>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                      <td className={tableCls.td}>
                        <div className="font-medium text-plum">{b?.event_category ?? "Event"}</div>
                        <div className="text-xs text-muted">
                          {b?.start_at ? fmtDate(b.start_at) : "—"}
                          {b?.halls?.name ? ` · ${b.halls.name}` : ""}
                        </div>
                      </td>
                      <td className={tableCls.td}>
                        <input
                          form={formId}
                          name="agreed_vendor_amount"
                          type="number"
                          min={0}
                          step="0.01"
                          defaultValue={a.agreed_vendor_amount}
                          aria-label="Total Agreed Amount"
                          className={`${inputCls} w-32 py-1.5 text-xs font-semibold`}
                        />
                      </td>
                      <td className={tableCls.td}>
                        <input
                          form={formId}
                          name="commission_amount"
                          type="number"
                          min={0}
                          step="0.01"
                          defaultValue={a.commission_amount}
                          aria-label="Commission Amount"
                          className={`${inputCls} w-32 py-1.5 text-xs font-semibold`}
                        />
                      </td>
                      <td className={`${tableCls.td} text-right`}>
                        <form id={formId} action={saveVendorAgreement} className="inline">
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="vendor_id" value={vendor.id} />
                          <input type="hidden" name="vendor_paid_amount" value={a.vendor_paid_amount} />
                          <input type="hidden" name="commission_received_amount" value={a.commission_received_amount} />
                          <input type="hidden" name="payment_status" value={a.payment_status} />
                          <input type="hidden" name="commission_status" value={a.commission_status} />
                          <button type="submit" className={`${btn.primary} py-1.5 text-xs`}>
                            Save
                          </button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Section 3: Financial Details (Edit Agreed Amount & Commission Amount per Booking) */}
      <Card title="3. Financial Details — Edit Agreed & Commission Amounts">
        {!agreements.length ? (
          <p className="text-sm text-muted">No booking agreements to edit yet.</p>
        ) : (
          <div className="space-y-3">
            {agreements.map((a) => {
              const b = a.bookings as unknown as { booking_no: number; event_category: string; customers: { full_name: string } | null } | null;
              return (
                <form
                  key={`${a.id}-${a.updated_at ?? ""}-${a.agreed_vendor_amount}-${a.commission_amount}`}
                  action={saveVendorAgreement}
                  className="grid items-end gap-3 rounded-xl border border-champagne/50 bg-ivory/40 p-3 sm:grid-cols-5"
                >
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="vendor_id" value={vendor.id} />
                  <input type="hidden" name="vendor_paid_amount" value={a.vendor_paid_amount} />
                  <input type="hidden" name="commission_received_amount" value={a.commission_received_amount} />
                  <input type="hidden" name="payment_status" value={a.payment_status} />
                  <input type="hidden" name="commission_status" value={a.commission_status} />
                  <div className="sm:col-span-2">
                    <p className="text-sm font-semibold text-plum">
                      SMS{String(b?.booking_no ?? 0).padStart(3, "0")} — {b?.customers?.full_name ?? "Customer"}
                    </p>
                    <p className="text-xs text-muted">{b?.event_category ?? "Event"}</p>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted">Agreed Amount (₹)</label>
                    <input name="agreed_vendor_amount" type="number" min={0} defaultValue={a.agreed_vendor_amount} className={`${inputCls} py-1.5 text-xs`} />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted">Commission Amount (₹)</label>
                    <input name="commission_amount" type="number" min={0} defaultValue={a.commission_amount} className={`${inputCls} py-1.5 text-xs`} />
                  </div>
                  <button className={`${btn.primary} py-1.5 text-xs`}>Save Terms</button>
                </form>
              );
            })}
          </div>
        )}

        {agreementAudits.length > 0 && (
          <div className="mt-4 border-t border-champagne/40 pt-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Previous Financial Changes</p>
            <ul className="space-y-1 text-xs text-muted">
              {agreementAudits.slice(0, 6).map((log) => {
                const od = log.old_data as { agreed_vendor_amount?: number; commission_amount?: number } | null;
                const nd = log.new_data as { agreed_vendor_amount?: number; commission_amount?: number } | null;
                return (
                  <li key={log.id}>
                    {fmtDate(log.created_at)}: Agreed {inr(Number(od?.agreed_vendor_amount ?? 0))} → {inr(Number(nd?.agreed_vendor_amount ?? 0))} · Commission {inr(Number(od?.commission_amount ?? 0))} → {inr(Number(nd?.commission_amount ?? 0))}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Card>

      {/* Section 4: Vendor Payments */}
      <Card title="4. Vendor Payments">
        {agreements.length > 0 && (
          <form action={recordVendorTransaction} className="mb-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <input type="hidden" name="vendor_id" value={vendor.id} />
            <input type="hidden" name="kind" value="vendor_payment" />
            <select name="agreement_id" required className={inputCls}>
              <option value="" disabled>Select Booking *</option>
              {agreements.map((a) => {
                const b = a.bookings as unknown as { booking_no: number; event_category: string } | null;
                return (
                  <option key={a.id} value={a.id}>
                    SMS{String(b?.booking_no ?? 0).padStart(3, "0")} — {b?.event_category ?? "Event"}
                  </option>
                );
              })}
            </select>
            <input name="amount" type="number" min={1} step="0.01" required placeholder="Amount Paid (₹) *" className={inputCls} />
            <input name="payment_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inputCls} />
            <select name="payment_mode" defaultValue="upi" className={inputCls}>
              {PAYMENT_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input name="transaction_reference" placeholder="Transaction Reference" className={inputCls} />
            <button className={btn.primary}>Record Payment</button>
          </form>
        )}

        {!vendorPayments.length ? (
          <p className="text-sm text-muted">No vendor payments recorded yet.</p>
        ) : (
          <div className={tableCls.wrap}>
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Payment Date</th>
                  <th className={tableCls.th}>Booking</th>
                  <th className={tableCls.th}>Mode &amp; Reference</th>
                  <th className={`${tableCls.th} text-right`}>Amount Paid</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {vendorPayments.map((t) => {
                  const b = t.bookings as unknown as { booking_no: number; event_category: string } | null;
                  return (
                    <tr key={t.id} className={tableCls.tr}>
                      <td className={tableCls.td}>{fmtDate(t.payment_date)}</td>
                      <td className={tableCls.td}>SMS{String(b?.booking_no ?? 0).padStart(3, "0")} ({b?.event_category ?? ""})</td>
                      <td className={`${tableCls.td} text-xs text-muted`}>
                        <span className="uppercase">{t.payment_mode}</span>
                        {t.transaction_reference ? ` · ${t.transaction_reference}` : ""}
                      </td>
                      <td className={`${tableCls.td} money text-right font-bold text-plum`}>{inr(Number(t.amount))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Section 5: Commission Collection History */}
      <Card title="5. Commission Collection History">
        <div className="mb-4 grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg bg-ivory p-3">
            <p className="text-xs text-muted">Commission Agreed</p>
            <p className="money mt-0.5 font-bold text-plum">{inr(totalCommissionAmount)}</p>
          </div>
          <div className="rounded-lg bg-ivory p-3">
            <p className="text-xs text-muted">Amount Actually Received</p>
            <p className="money mt-0.5 font-bold text-emerald-700">{inr(totalCommissionReceived)}</p>
          </div>
          <div className="rounded-lg bg-ivory p-3">
            <p className="text-xs text-muted">Pending Commission Collection</p>
            <p className="money mt-0.5 font-bold text-amber-800">{inr(pendingCommissionCollection)}</p>
          </div>
        </div>

        {agreements.length > 0 && (
          <form action={recordVendorTransaction} className="mb-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <input type="hidden" name="vendor_id" value={vendor.id} />
            <input type="hidden" name="kind" value="commission_receipt" />
            <select name="agreement_id" required className={inputCls}>
              <option value="" disabled>Select Booking *</option>
              {agreements.map((a) => {
                const b = a.bookings as unknown as { booking_no: number; event_category: string } | null;
                return (
                  <option key={a.id} value={a.id}>
                    SMS{String(b?.booking_no ?? 0).padStart(3, "0")} — {b?.event_category ?? "Event"}
                  </option>
                );
              })}
            </select>
            <input name="amount" type="number" min={1} step="0.01" required placeholder="Commission Received (₹) *" className={inputCls} />
            <input name="payment_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inputCls} />
            <select name="payment_mode" defaultValue="upi" className={inputCls}>
              {PAYMENT_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input name="transaction_reference" placeholder="Payment Reference" className={inputCls} />
            <button className={btn.royal}>Record Commission</button>
          </form>
        )}

        {!commissionReceipts.length ? (
          <p className="text-sm text-muted">No commission receipts recorded yet.</p>
        ) : (
          <div className={tableCls.wrap}>
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Received Date</th>
                  <th className={tableCls.th}>Booking</th>
                  <th className={tableCls.th}>Mode &amp; Reference</th>
                  <th className={`${tableCls.th} text-right`}>Amount Received</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {commissionReceipts.map((t) => {
                  const b = t.bookings as unknown as { booking_no: number; event_category: string } | null;
                  return (
                    <tr key={t.id} className={tableCls.tr}>
                      <td className={tableCls.td}>{fmtDate(t.payment_date)}</td>
                      <td className={tableCls.td}>SMS{String(b?.booking_no ?? 0).padStart(3, "0")} ({b?.event_category ?? ""})</td>
                      <td className={`${tableCls.td} text-xs text-muted`}>
                        <span className="uppercase">{t.payment_mode}</span>
                        {t.transaction_reference ? ` · ${t.transaction_reference}` : ""}
                      </td>
                      <td className={`${tableCls.td} money text-right font-bold text-emerald-700`}>{inr(Number(t.amount))}</td>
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
