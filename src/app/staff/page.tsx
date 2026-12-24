import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui";
import { StaffCalendarClient } from "./calendar-client";

export default async function StaffCalendarPage() {
  const supabase = await createClient();

  const [hallsRes, vendorsRes, bookingsRes, balancesRes, holdsRes, assignRes] = await Promise.all([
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
      .neq("status", "cancelled"),
    supabase.from("booking_balances").select("booking_id, pending_balance"),
    supabase
      .from("booking_holds")
      .select("id, hall_id, start_at, end_at, expires_at, halls(name), customers(full_name)")
      .is("released_at", null)
      .gt("expires_at", new Date().toISOString()),
    supabase.from("vendor_assignments").select("booking_id, vendors(name)"),
  ]);

  const halls = hallsRes.data ?? [];
  if (!halls.length) {
    return (
      <div className="rounded-lg border border-champagne bg-white p-8">
        <EmptyState
          title="No halls configured yet"
          hint="Ask an administrator to add halls in Settings so you can view availability and create bookings."
        />
      </div>
    );
  }

  const balMap = new Map((balancesRes.data ?? []).map((b) => [b.booking_id, Number(b.pending_balance)]));
  const vendorMap = new Map<string, string[]>();
  (assignRes.data ?? []).forEach((a) => {
    const name = (a.vendors as unknown as { name: string } | null)?.name;
    if (!name) return;
    vendorMap.set(a.booking_id, [...(vendorMap.get(a.booking_id) ?? []), name]);
  });

  return (
    <StaffCalendarClient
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
      bookings={(bookingsRes.data ?? []).map((b) => ({
        id: b.id,
        booking_no: b.booking_no,
        hall_id: b.hall_id,
        hall_name: (b.halls as unknown as { name: string } | null)?.name ?? "",
        customer_name: (b.customers as unknown as { full_name: string } | null)?.full_name ?? "",
        customer_phone: (b.customers as unknown as { phone: string } | null)?.phone ?? "",
        event_category: b.event_category,
        start_at: b.start_at,
        end_at: b.end_at,
        status: b.status,
        notes: b.notes,
        total_amount: Number(b.total_amount),
        pending_balance: balMap.get(b.id) ?? Number(b.total_amount),
        vendors: vendorMap.get(b.id) ?? [],
      }))}
      holds={(holdsRes.data ?? []).map((h) => ({
        id: h.id,
        hall_id: h.hall_id,
        hall_name: (h.halls as unknown as { name: string } | null)?.name ?? "",
        customer_name: (h.customers as unknown as { full_name: string } | null)?.full_name ?? null,
        start_at: h.start_at,
        end_at: h.end_at,
        expires_at: h.expires_at,
      }))}
    />
  );
}
