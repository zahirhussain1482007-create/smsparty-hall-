import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, Metric, PageHeader, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { PAYMENT_MODES, VENDOR_CATEGORIES, paymentModeLabel } from "@/lib/constants";
import { PaymentMethodTabs } from "@/components/payment-method-tabs";
import {
  deleteOrDeactivateVendor,
  recordVendorTransaction,
  saveVendorAgreement,
  toggleVendorActive,
  updateVendorProfile,
} from "../actions";

export const dynamic = "force-dynamic";

type BookingInfo = {
  id: string;
  booking_no: number;
  event_category: string;
  start_at: string;
  status: string;
  halls: { name: string } | null;
  customers: { id: string; full_name: string; phone: string; email: string | null } | null;
};

type UnifiedVendorBooking = {
  agreement_id: string | null;
  booking_id: string;
  agreed_vendor_amount: number;
  commission_amount: number;
  vendor_paid_amount: number;
  commission_received_amount: number;
  payment_status: string;
  commission_status: string;
  payment_mode: string;
  updated_at: string | null;
  booking: BookingInfo | null;
};

function extractModeFromNotes(notes?: string | null): string {
  const m = notes?.match(/\[mode:([a-z_]+)\]/i);
  return m?.[1] || "upi";
}

export default async function VendorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const [vendorRes, assignRes, refRes, agreementsRes, txnsRes, auditRes] = await Promise.all([
    supabase.from("vendors").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase
      .from("vendor_assignments")
      .select("booking_id, bookings(id, booking_no, event_category, start_at, status, halls(name), customers(id, full_name, phone, email))")
      .eq("vendor_id", id),
    supabase
      .from("vendor_referrals")
      .select("booking_id, bookings(id, booking_no, event_category, start_at, status, halls(name), customers(id, full_name, phone, email)), vendor_commissions(deal_amount, expected_amount, status)")
      .eq("vendor_id", id),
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

  const vendor = vendorRes.data;
  if (!vendor) notFound();

  const agreements = agreementsRes.error ? [] : (agreementsRes.data ?? []);
  const txns = txnsRes.error ? [] : (txnsRes.data ?? []);
  const vendorPayments = txns.filter((t) => t.kind === "vendor_payment");
  const commissionReceipts = txns.filter((t) => t.kind === "commission_receipt");

  // Merge vendor_agreements + vendor_referrals + vendor_assignments by booking_id
  // so bookings linked during Calendar/Staff booking ALWAYS appear immediately!
  const byBooking = new Map<string, UnifiedVendorBooking>();

  for (const a of agreements) {
    byBooking.set(a.booking_id, {
      agreement_id: a.id,
      booking_id: a.booking_id,
      agreed_vendor_amount: Number(a.agreed_vendor_amount || 0),
      commission_amount: Number(a.commission_amount || 0),
      vendor_paid_amount: Number(a.vendor_paid_amount || 0),
      commission_received_amount: Number(a.commission_received_amount || 0),
      payment_status: a.payment_status,
      commission_status: a.commission_status,
      payment_mode: extractModeFromNotes((a as { notes?: string | null }).notes),
      updated_at: a.updated_at ?? null,
      booking: (a.bookings as unknown as BookingInfo | null) ?? null,
    });
  }

  for (const r of refRes.data ?? []) {
    const comms = (r.vendor_commissions as unknown as { deal_amount: number | null; expected_amount: number | null; status: string }[] | null) ?? [];
    const firstComm = comms[0];
    const existing = byBooking.get(r.booking_id);
    if (!existing) {
      byBooking.set(r.booking_id, {
        agreement_id: null,
        booking_id: r.booking_id,
        agreed_vendor_amount: Number(firstComm?.deal_amount ?? 0),
        commission_amount: Number(firstComm?.expected_amount ?? 0),
        vendor_paid_amount: 0,
        commission_received_amount: 0,
        payment_status: "pending",
        commission_status: firstComm?.status ?? "pending",
        payment_mode: "upi",
        updated_at: null,
        booking: (r.bookings as unknown as BookingInfo | null) ?? null,
      });
    } else if (existing.agreed_vendor_amount === 0 && firstComm?.deal_amount) {
      existing.agreed_vendor_amount = Number(firstComm.deal_amount);
      existing.commission_amount = Number(firstComm.expected_amount ?? existing.commission_amount);
    }
  }

  for (const asg of assignRes.data ?? []) {
    if (!byBooking.has(asg.booking_id)) {
      byBooking.set(asg.booking_id, {
        agreement_id: null,
        booking_id: asg.booking_id,
        agreed_vendor_amount: 0,
        commission_amount: 0,
        vendor_paid_amount: 0,
        commission_received_amount: 0,
        payment_status: "pending",
        commission_status: "pending",
        payment_mode: "upi",
        updated_at: null,
        booking: (asg.bookings as unknown as BookingInfo | null) ?? null,
      });
    }
  }

  const unifiedBookings = Array.from(byBooking.values()).sort((a, b) =>
    (b.booking?.start_at ?? "").localeCompare(a.booking?.start_at ?? "")
  );

  const agreementIds = new Set(agreements.map((a) => a.id));
  const agreementAudits = (auditRes.data ?? []).filter((a) => {
    const nd = a.new_data as { vendor_id?: string } | null;
    return nd?.vendor_id === id || (a.old_data && agreementIds.has(a.id));
  });

  const totalAgreedAmount = unifiedBookings.reduce((s, a) => s + a.agreed_vendor_amount, 0);
  const totalCommissionAmount = unifiedBookings.reduce((s, a) => s + a.commission_amount, 0);
  const totalAmountPaid = unifiedBookings.reduce((s, a) => s + a.vendor_paid_amount, 0);
  const totalCommissionReceived = unifiedBookings.reduce((s, a) => s + a.commission_received_amount, 0);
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
                {unifiedBookings.length > 0 ? "Archive / Deactivate" : "Delete Vendor"}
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
              {vendor.is_active ? "Active" : "Inactive"} ({unifiedBookings.length} Bookings)
            </div>
          </div>
          <div className="flex items-end sm:col-span-2">
            <SubmitButton label="Save Vendor Info" pendingLabel="Updating..." className={`${btn.royal} w-full`} />
          </div>
        </form>
      </Card>

      {/* Section 2: Booking Listings (Live-synced from Booking Calendar with Customer Details & Manual Amount Entry) */}
      <Card title="2. Booking Listings — Customer Details & Manual Amount Entry" className="overflow-hidden !p-0">
        {!unifiedBookings.length ? (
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
                  <th className={tableCls.th}>Payment Method</th>
                  <th className={`${tableCls.th} text-right`}>Save</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {unifiedBookings.map((a) => {
                  const b = a.booking;
                  const cust = b?.customers;
                  const formId = `listing-form-${a.booking_id}`;
                  return (
                    <tr key={`${a.booking_id}-${a.updated_at ?? ""}-${a.agreed_vendor_amount}-${a.commission_amount}`} className={tableCls.tr}>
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
                      <td className={tableCls.td}>
                        <select
                          form={formId}
                          name="payment_mode"
                          defaultValue={a.payment_mode}
                          aria-label="Payment Method"
                          className={`${inputCls} w-32 py-1.5 text-xs font-medium`}
                        >
                          {PAYMENT_MODES.filter(([v]) => v !== "other").map(([v, l]) => (
                            <option key={v} value={v}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className={`${tableCls.td} text-right`}>
                        <form id={formId} action={saveVendorAgreement} className="inline">
                          <input type="hidden" name="id" value={a.agreement_id ?? ""} />
                          <input type="hidden" name="vendor_id" value={vendor.id} />
                          <input type="hidden" name="booking_id" value={a.booking_id} />
                          <input type="hidden" name="vendor_paid_amount" value={a.vendor_paid_amount} />
                          <input type="hidden" name="commission_received_amount" value={a.commission_received_amount} />
                          <input type="hidden" name="payment_status" value={a.payment_status} />
                          <input type="hidden" name="commission_status" value={a.commission_status} />
                          <SubmitButton label="Save" pendingLabel="Saving..." className={`${btn.primary} py-1.5 text-xs`} />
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

      {/* Section 3: Financial Details (Audit Trail) */}
      <Card title="3. Financial Details — Change History">
        {agreementAudits.length === 0 ? (
          <p className="text-sm text-muted">
            Edit Agreed Amount or Commission Amount directly in Booking Listings above; changes are recorded here.
          </p>
        ) : (
          <ul className="space-y-1 text-xs text-muted">
            {agreementAudits.slice(0, 10).map((log) => {
              const od = log.old_data as { agreed_vendor_amount?: number; commission_amount?: number } | null;
              const nd = log.new_data as { agreed_vendor_amount?: number; commission_amount?: number } | null;
              return (
                <li key={log.id}>
                  {fmtDate(log.created_at)}: Agreed {inr(Number(od?.agreed_vendor_amount ?? 0))} → {inr(Number(nd?.agreed_vendor_amount ?? 0))} · Commission {inr(Number(od?.commission_amount ?? 0))} → {inr(Number(nd?.commission_amount ?? 0))}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Section 4: Vendor Payments */}
      <Card title="4. Vendor Payments">
        {agreements.length > 0 ? (
          <form action={recordVendorTransaction} className="mb-5 space-y-3">
            <input type="hidden" name="vendor_id" value={vendor.id} />
            <input type="hidden" name="kind" value="vendor_payment" />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
              <input name="transaction_reference" placeholder="Transaction Reference" className={inputCls} />
              <button className={btn.primary}>Record Payment</button>
            </div>
            <PaymentMethodTabs name="payment_mode" defaultValue="upi" label="Payment Method" />
          </form>
        ) : unifiedBookings.length > 0 ? (
          <p className="mb-4 text-xs text-muted">
            Save the Agreed Amount in Booking Listings above (or run migration 0004/0008) to record multi-instalment vendor payouts.
          </p>
        ) : null}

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
                        <span className="rounded bg-plum/10 px-2 py-0.5 font-medium text-plum">{paymentModeLabel(t.payment_mode)}</span>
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
          <div className="flex flex-col rounded-lg bg-ivory p-3">
            <p className="h-5 text-xs text-muted">Commission Agreed</p>
            <p className="money mt-1.5 text-lg font-bold leading-none tabular-nums text-plum">{inr(totalCommissionAmount)}</p>
          </div>
          <div className="flex flex-col rounded-lg bg-ivory p-3">
            <p className="h-5 text-xs text-muted">Amount Actually Received</p>
            <p className="money mt-1.5 text-lg font-bold leading-none tabular-nums text-emerald-700">{inr(totalCommissionReceived)}</p>
          </div>
          <div className="flex flex-col rounded-lg bg-ivory p-3">
            <p className="h-5 text-xs text-muted">Pending Commission Collection</p>
            <p className="money mt-1.5 text-lg font-bold leading-none tabular-nums text-amber-800">{inr(pendingCommissionCollection)}</p>
          </div>
        </div>

        {agreements.length > 0 && (
          <form action={recordVendorTransaction} className="mb-5 space-y-3">
            <input type="hidden" name="vendor_id" value={vendor.id} />
            <input type="hidden" name="kind" value="commission_receipt" />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
              <input name="transaction_reference" placeholder="Payment Reference" className={inputCls} />
              <button className={btn.royal}>Record Commission</button>
            </div>
            <PaymentMethodTabs name="payment_mode" defaultValue="upi" label="Commission Payment Method" />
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
                        <span className="rounded bg-plum/10 px-2 py-0.5 font-medium text-plum">{paymentModeLabel(t.payment_mode)}</span>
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
