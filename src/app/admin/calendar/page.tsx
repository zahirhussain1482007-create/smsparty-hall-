import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, PageHeader, btn } from "@/components/ui";
import type { BookingStatus } from "@/lib/constants";
import { CalendarClient } from "./calendar-client";

export default async function CalendarPage() {
  const supabase = await createClient();
  const [hallsRes, bookingsRes, holdsRes, customersRes] = await Promise.all([
    supabase.from("halls").select("id, name").eq("is_active", true).is("deleted_at", null).order("name"),
    supabase
      .from("bookings")
      .select("id, booking_no, hall_id, event_category, start_at, end_at, status, halls(name), customers(full_name)")
      .is("deleted_at", null)
      .neq("status", "cancelled"),
    supabase
      .from("booking_holds")
      .select("id, hall_id, start_at, end_at, expires_at, halls(name), customers(full_name)")
      .is("released_at", null)
      .gt("expires_at", new Date().toISOString()),
    supabase.from("customers").select("id, full_name, phone").is("deleted_at", null).order("full_name").limit(100),
  ]);

  const halls = hallsRes.data ?? [];

  return (
    <>
      <PageHeader
        title="Booking Calendar"
        subtitle="Monthly, weekly, daily, and hall-wise availability."
        action={<Link href="/admin/bookings/new" className={btn.primary}><Plus className="h-4 w-4" />New Booking</Link>}
      />
      {!halls.length ? (
        <div className="rounded-lg border border-champagne/60 bg-white">
          <EmptyState
            title="No halls configured"
            hint="Add your hall in Settings to use the booking calendar."
            action={{ href: "/admin/settings", label: "Configure Halls" }}
          />
        </div>
      ) : (
        <CalendarClient
          halls={halls}
          bookings={(bookingsRes.data ?? []).map((b) => ({
            id: b.id,
            booking_no: b.booking_no,
            hall_id: b.hall_id,
            hall_name: (b.halls as unknown as { name: string } | null)?.name ?? "",
            customer_name: (b.customers as unknown as { full_name: string } | null)?.full_name ?? "",
            event_category: b.event_category,
            start_at: b.start_at,
            end_at: b.end_at,
            status: b.status as BookingStatus,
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
          customers={(customersRes.data ?? []).map((c) => ({ id: c.id, label: `${c.full_name} (${c.phone})` }))}
        />
      )}
    </>
  );
}
