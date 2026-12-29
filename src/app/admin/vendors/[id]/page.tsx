import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, Metric, PageHeader, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { PAYMENT_MODES } from "@/lib/constants";
import { recordVendorTransaction, saveVendorAgreement } from "../actions";

export const dynamic = "force-dynamic";

export default async function VendorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const [vendorRes, agreementsRes, txnsRes] = await Promise.all([
    supabase.from("vendors").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase
      .from("vendor_agreements")
      .select("*, bookings(id, booking_no, event_category, start_at, status, customers(full_name))")
      .eq("vendor_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("vendor_payment_transactions")
      .select("*, bookings(booking_no, event_category)")
      .eq("vendor_id", id)
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  const vendor = vendorRes.data;
  if (!vendor) notFound();

  const agreements = agreementsRes.data ?? [];
  const txns = txnsRes.error ? [] : (txnsRes.data ?? []);

  const totalAgreedAmount = agreements.reduce((s, a) => s + Number(a.agreed_vendor_amount || 0), 0);
  const totalCommissionAmount = agreements.reduce((s, a) => s + Number(a.commission_amount || 0), 0);
  const totalAmountPaid = agreements.reduce((s, a) => s + Number(a.vendor_paid_amount || 0), 0);
  const totalCommissionReceived = agreements.reduce((s, a) => s + Number(a.commission_received_amount || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={vendor.name}
        subtitle={`${vendor.category.replace("_", " ").toUpperCase()} · ${vendor.contact_person || "No contact person"} ${vendor.phone ? `· ${vendor.phone}` : ""}`}
        action={
          <Link href="/admin/vendors" className={btn.secondary}>
            Back to Vendors
          </Link>
        }
      />

      {/* Vendor Profile Info */}
      <Card>
        <div className="grid gap-4 text-sm sm:grid-cols-4">
          <div>
            <p className="text-xs uppercase text-muted">Vendor Name</p>
            <p className="mt-0.5 font-semibold text-plum">{vendor.name}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted">Category</p>
            <p className="mt-0.5 capitalize font-medium text-plum">{vendor.category.replace("_", " ")}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted">Contact Details</p>
            <p className="mt-0.5 text-plum">
              {vendor.contact_person || "—"}
              {vendor.phone && <span className="block text-xs text-muted">{vendor.phone}</span>}
              {vendor.email && <span className="block text-xs text-muted">{vendor.email}</span>}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted">Associated Bookings</p>
            <p className="mt-0.5 font-semibold text-plum">{agreements.length} Booking(s)</p>
          </div>
        </div>
      </Card>

      {/* 4 Summary Cards (No Net Payable) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric label="Total Agreed Amount" value={inr(totalAgreedAmount)} />
        <Metric label="Total Commission Amount" value={inr(totalCommissionAmount)} />
        <Metric label="Total Amount Paid" value={inr(totalAmountPaid)} />
        <Metric label="Total Commission Received" value={inr(totalCommissionReceived)} />
      </div>

      {/* Individual Booking-Wise Listing (Booking ID, Event Name, Total Agreed Amount, Commission Amount) */}
      <Card title="Booking-Wise Financial Listing" className="overflow-hidden !p-0">
        {!agreements.length ? (
          <EmptyState title="No bookings linked to this vendor yet" hint="Select this vendor when creating or editing a booking." />
        ) : (
          <div className={tableCls.wrap}>
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Booking ID</th>
                  <th className={tableCls.th}>Event Name</th>
                  <th className={tableCls.th}>Total Agreed Amount</th>
                  <th className={tableCls.th}>Commission Amount</th>
                  <th className={`${tableCls.th} text-right`}>Edit Terms</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {agreements.map((a) => {
                  const b = a.bookings as unknown as {
                    id: string;
                    booking_no: number;
                    event_category: string;
                    start_at: string;
                    customers: { full_name: string } | null;
                  } | null;
                  return (
                    <tr key={a.id} className={tableCls.tr}>
                      <td className={`${tableCls.td} font-semibold text-plum`}>
                        {b ? (
                          <Link href={`/admin/bookings/${b.id}`} className="text-royal underline">
                            SMS{String(b.booking_no).padStart(3, "0")}
                          </Link>
                        ) : "—"}
                      </td>
                      <td className={tableCls.td}>
                        <div className="font-medium text-plum">{b?.event_category ?? "Event"}</div>
                        <div className="text-xs text-muted">
                          {b?.customers?.full_name ?? ""} {b?.start_at ? `· ${fmtDate(b.start_at)}` : ""}
                        </div>
                      </td>
                      <td className={`${tableCls.td} money font-semibold text-plum`}>
                        {inr(Number(a.agreed_vendor_amount || 0))}
                      </td>
                      <td className={`${tableCls.td} money font-semibold text-royal`}>
                        {inr(Number(a.commission_amount || 0))}
                      </td>
                      <td className={`${tableCls.td} text-right`}>
                        <form action={saveVendorAgreement} className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="vendor_id" value={vendor.id} />
                          <input type="hidden" name="vendor_paid_amount" value={a.vendor_paid_amount} />
                          <input type="hidden" name="commission_received_amount" value={a.commission_received_amount} />
                          <input type="hidden" name="payment_status" value={a.payment_status} />
                          <input type="hidden" name="commission_status" value={a.commission_status} />
                          <input
                            name="agreed_vendor_amount"
                            type="number"
                            min={0}
                            defaultValue={a.agreed_vendor_amount}
                            aria-label="Agreed Amount"
                            className={`${inputCls} w-24 py-1 text-xs`}
                          />
                          <input
                            name="commission_amount"
                            type="number"
                            min={0}
                            defaultValue={a.commission_amount}
                            aria-label="Commission Amount"
                            className={`${inputCls} w-24 py-1 text-xs`}
                          />
                          <button className={`${btn.royal} py-1 text-xs`}>Save</button>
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

      {/* Record Vendor Payment / Commission Collection (Multi-instalment) */}
      {agreements.length > 0 && (
        <Card title="Record Vendor Payment or Commission Receipt">
          <form action={recordVendorTransaction} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <input type="hidden" name="vendor_id" value={vendor.id} />
            <select name="agreement_id" required className={inputCls}>
              <option value="" disabled>Select Booking *</option>
              {agreements.map((a) => {
                const b = a.bookings as unknown as { id: string; booking_no: number; event_category: string } | null;
                return (
                  <option key={a.id} value={a.id}>
                    SMS{String(b?.booking_no ?? 0).padStart(3, "0")} — {b?.event_category ?? "Event"}
                  </option>
                );
              })}
            </select>
            <input type="hidden" name="booking_id" value={agreements[0]?.booking_id ?? ""} />
            <select name="kind" required className={inputCls}>
              <option value="vendor_payment">Vendor Payment</option>
              <option value="commission_receipt">Commission Received</option>
            </select>
            <input name="amount" type="number" min={1} step="0.01" required placeholder="Amount (₹) *" className={inputCls} />
            <input name="payment_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inputCls} />
            <select name="payment_mode" defaultValue="upi" className={inputCls}>
              {PAYMENT_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input name="transaction_reference" placeholder="UTR / Ref No." className={inputCls} />
            <input name="notes" placeholder="Notes (optional)" className={`${inputCls} sm:col-span-2 lg:col-span-4`} />
            <button className={`${btn.primary} sm:col-span-1 lg:col-span-2`}>Record Transaction</button>
          </form>
        </Card>
      )}

      {/* Preserved Vendor Payment & Commission History */}
      <Card title="Vendor Payment & Commission Collection History" className="overflow-hidden !p-0">
        {!txns.length ? (
          <EmptyState title="No payment or commission transactions recorded yet" hint="Use the form above to record instalments while preserving full history." />
        ) : (
          <div className={tableCls.wrap}>
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Date</th>
                  <th className={tableCls.th}>Booking</th>
                  <th className={tableCls.th}>Type</th>
                  <th className={tableCls.th}>Mode &amp; Reference</th>
                  <th className={`${tableCls.th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {txns.map((t) => {
                  const b = t.bookings as unknown as { booking_no: number; event_category: string } | null;
                  return (
                    <tr key={t.id} className={tableCls.tr}>
                      <td className={tableCls.td}>{fmtDate(t.payment_date)}</td>
                      <td className={tableCls.td}>
                        SMS{String(b?.booking_no ?? 0).padStart(3, "0")} ({b?.event_category ?? ""})
                      </td>
                      <td className={tableCls.td}>
                        <span className={t.kind === "commission_receipt" ? "rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800" : "rounded-full bg-lavender px-2.5 py-0.5 text-xs font-medium text-plum"}>
                          {t.kind === "commission_receipt" ? "Commission Received" : "Vendor Payment"}
                        </span>
                      </td>
                      <td className={`${tableCls.td} text-xs text-muted`}>
                        <span className="uppercase">{t.payment_mode}</span>
                        {t.transaction_reference ? ` · ${t.transaction_reference}` : ""}
                      </td>
                      <td className={`${tableCls.td} money text-right font-bold text-plum`}>
                        {inr(Number(t.amount))}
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
