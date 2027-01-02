import Link from "next/link";
import { Plus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, btn } from "@/components/ui";
import { OrderManagementClient, type OrderRow } from "./order-management-client";

export const dynamic = "force-dynamic";

export default async function OrderManagementPage() {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("enquiries")
    .select("id, event_type, event_date, status, created_at, customers!inner(id, full_name, phone)")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  const enquiryIds = (data ?? []).map((e) => e.id);
  const financialsByEnquiry = new Map<
    string,
    {
      bookingId: string;
      bookingNo: number;
      bookingStatus: string;
      advance: number;
      paid: number;
      refund: number;
      approvedRefund: number;
      refundStatus: string | null;
      modes: Set<string>;
    }
  >();

  if (enquiryIds.length > 0) {
    const { data: linkedBookings } = await supabase
      .from("bookings")
      .select("id, booking_no, enquiry_id, status")
      .in("enquiry_id", enquiryIds)
      .is("deleted_at", null);

    const bookingIds = (linkedBookings ?? []).map((b) => b.id);
    const payMap = new Map<string, { advance: number; paid: number; refund: number; modes: Set<string> }>();
    const cancelMap = new Map<string, { refund_amount: number; refund_status: string | null }>();
    const enqCancelMap = new Map<string, { booking_status: string | null; refund_amount: number; refund_status: string | null }>();

    if (bookingIds.length > 0) {
      const [payRes, cancelRes, enqCancelRes] = await Promise.all([
        supabase.from("payments").select("booking_id, kind, mode, amount").in("booking_id", bookingIds),
        supabase
          .from("bookings")
          .select("id, refund_amount, refund_status")
          .in("id", bookingIds)
          .eq("status", "cancelled"),
        supabase
          .from("enquiries")
          .select("id, booking_status, refund_amount, refund_status")
          .in("id", enquiryIds),
      ]);

      for (const cRow of cancelRes.data ?? []) {
        cancelMap.set(cRow.id, {
          refund_amount: Number(cRow.refund_amount ?? 0),
          refund_status: cRow.refund_status ?? null,
        });
      }
      for (const er of enqCancelRes.data ?? []) {
        enqCancelMap.set(er.id, {
          booking_status: er.booking_status ?? null,
          refund_amount: Number(er.refund_amount ?? 0),
          refund_status: er.refund_status ?? null,
        });
      }
      for (const p of payRes.data ?? []) {
        const cur = payMap.get(p.booking_id) ?? { advance: 0, paid: 0, refund: 0, modes: new Set<string>() };
        const amt = Number(p.amount || 0);
        if (p.mode) cur.modes.add(p.mode);
        if (p.kind === "advance") cur.advance += amt;
        if (p.kind === "refund") {
          cur.refund += amt;
          cur.paid -= amt;
        } else {
          cur.paid += amt;
        }
        payMap.set(p.booking_id, cur);
      }

      for (const b of linkedBookings ?? []) {
        if (!b.enquiry_id) continue;
        const pf = payMap.get(b.id) ?? { advance: 0, paid: 0, refund: 0, modes: new Set<string>() };
        const cm = cancelMap.get(b.id);
        const em = enqCancelMap.get(b.enquiry_id);
        const approvedRefund = Math.max(cm?.refund_amount ?? 0, em?.refund_amount ?? 0);
        const isCompletedRefund = cm?.refund_status === "refund_completed" || em?.refund_status === "refund_completed";
        const effectiveRefund = pf.refund > 0 ? pf.refund : isCompletedRefund ? approvedRefund : 0;

        const existing = financialsByEnquiry.get(b.enquiry_id);
        if (existing) {
          existing.advance += pf.advance;
          existing.paid += pf.paid;
          existing.refund += effectiveRefund;
          existing.approvedRefund = Math.max(existing.approvedRefund, approvedRefund);
          pf.modes.forEach((m) => existing.modes.add(m));
          if (b.status === "cancelled" || em?.booking_status === "cancelled") {
            existing.bookingStatus = "cancelled";
            existing.refundStatus = cm?.refund_status ?? em?.refund_status ?? existing.refundStatus;
          }
        } else {
          financialsByEnquiry.set(b.enquiry_id, {
            bookingId: b.id,
            bookingNo: b.booking_no,
            bookingStatus: b.status === "cancelled" || em?.booking_status === "cancelled" ? "cancelled" : b.status,
            advance: pf.advance,
            paid: pf.paid,
            refund: effectiveRefund,
            approvedRefund,
            refundStatus: cm?.refund_status ?? em?.refund_status ?? null,
            modes: new Set(pf.modes),
          });
        }
      }
    }
  }

  const rows: OrderRow[] = (data ?? []).map((e) => {
    const c = e.customers as unknown as { full_name: string; phone: string };
    const fin = financialsByEnquiry.get(e.id);
    return {
      id: e.id,
      customer_name: c.full_name,
      customer_phone: c.phone,
      event_type: e.event_type,
      event_date: e.event_date,
      created_at: e.created_at,
      status: e.status,
      booking_id: fin?.bookingId ?? null,
      booking_no: fin?.bookingNo ?? null,
      booking_status: fin?.bookingStatus ?? null,
      advance: fin?.advance ?? 0,
      paid: fin?.paid ?? 0,
      refund: fin?.refund ?? 0,
      approved_refund: fin?.approvedRefund ?? 0,
      refund_status: fin?.refundStatus ?? null,
      payment_modes: fin ? Array.from(fin.modes) : [],
    };
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Order Management"
        subtitle={`${rows.length} order${rows.length === 1 ? "" : "s"}`}
        action={
          <Link href="/admin/enquiries/new" className={btn.primary}>
            <Plus className="h-4 w-4" />
            Add New Order
          </Link>
        }
      />
      {error ? (
        <p className="rounded-xl border border-danger/40 bg-white p-6 text-sm text-danger">
          Could not load order management: {error.message}
        </p>
      ) : (
        <OrderManagementClient rows={rows} />
      )}
    </div>
  );
}
