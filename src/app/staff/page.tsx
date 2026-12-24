import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, PageHeader } from "@/components/ui";
import { GlassCalendarClient, type GlassBookingItem } from "@/app/admin/calendar/glass-calendar-client";

export default async function StaffCalendarPage() {
  await requireStaff();
  const supabase = await createClient();

  const [hallsRes, vendorsRes, bookingsRes, paymentsRes, balancesRes, assignRes] = await Promise.all([
    supabase.from("halls").select("id, name, capacity").eq("is_active", true).is("deleted_at", null).order("name"),
    supabase
      .from("vendors")
      .select("id, name, category, commission_type, commission_rate, commission_fixed, commission_agreement, vendor_services(description)")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("name"),
    supabase
      .from("bookings")
      .select("id, booking_no, hall_id, event_category, start_at, end_at, status, total_amount, notes, halls(name), customers(full_name, phone)")
      .is("deleted_at", null)
      .in("status", ["confirmed", "completed"]),
    supabase.from("payments").select("booking_id, txn_no, kind, amount").order("txn_no", { ascending: true }),
    supabase.from("booking_balances").select("booking_id, net_received, pending_balance"),
    supabase.from("vendor_assignments").select("booking_id, vendors(name)"),
  ]);

  const halls = hallsRes.data ?? [];
  if (!halls.length) {
    return (
      <div className="rounded-xl border border-champagne bg-white/90 p-8 shadow-sm">
        <EmptyState
          title="No halls configured yet"
          hint="Ask an administrator to add halls in Settings so you can view availability and create bookings."
        />
      </div>
    );
  }

  const firstTxnByBooking = new Map<string, number>();
  (paymentsRes.data ?? []).forEach((p) => {
    if (!firstTxnByBooking.has(p.booking_id)) {
      firstTxnByBooking.set(p.booking_id, p.txn_no);
    }
  });

  const balMap = new Map(
    (balancesRes.data ?? []).map((b) => [
      b.booking_id,
      { net: Number(b.net_received), pending: Number(b.pending_balance) },
    ]),
  );

  const vendorMap = new Map<string, string[]>();
  (assignRes.data ?? []).forEach((a) => {
    const name = (a.vendors as unknown as { name: string } | null)?.name;
    if (!name) return;
    vendorMap.set(a.booking_id, [...(vendorMap.get(a.booking_id) ?? []), name]);
  });

  const items: GlassBookingItem[] = (bookingsRes.data ?? []).map((b) => {
    const bal = balMap.get(b.id);
    const total_amount = Number(b.total_amount);
    const total_paid = bal?.net ?? 0;
    const pending_balance = bal?.pending ?? total_amount;
    const payment_status: GlassBookingItem["payment_status"] =
      pending_balance > 0 ? "Pending" : pending_balance === 0 ? "Fully Paid" : "Overpaid";
    const firstTxn = firstTxnByBooking.get(b.id);

    return {
      id: b.id,
      booking_no: b.booking_no,
      txn_id: firstTxn != null ? `TXN-${firstTxn}` : `BK-${b.booking_no}`,
      hall_id: b.hall_id,
      hall_name: (b.halls as unknown as { name: string } | null)?.name ?? "",
      customer_name: (b.customers as unknown as { full_name: string } | null)?.full_name ?? "",
      customer_phone: (b.customers as unknown as { phone: string } | null)?.phone ?? "",
      event_category: b.event_category,
      start_at: b.start_at,
      end_at: b.end_at,
      status: b.status,
      notes: b.notes,
      total_amount,
      total_paid,
      pending_balance,
      payment_status,
      vendors: vendorMap.get(b.id) ?? [],
    };
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Booking Calendar"
        subtitle="Click any available date or slot to create a booking, or click a booking to inspect details."
      />
      <GlassCalendarClient
        halls={halls}
        vendors={(vendorsRes.data ?? []).map((v) => ({
          id: v.id,
          name: v.name,
          category: v.category,
          commission_type: v.commission_type,
          commission_rate: v.commission_rate,
          commission_fixed: v.commission_fixed,
          commission_agreement: v.commission_agreement,
          services: ((v.vendor_services ?? []) as { description: string | null }[])
            .map((s) => s.description)
            .filter((d): d is string => Boolean(d)),
        }))}
        bookings={items}
      />
    </div>
  );
}
