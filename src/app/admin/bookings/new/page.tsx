import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, btn } from "@/components/ui";
import { BookingForm } from "./booking-form";

export default async function NewBookingPage({ searchParams }: {
  searchParams: Promise<{ enquiry?: string; date?: string; hall?: string; customer?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();

  const [customersRes, hallsRes, packagesRes, enquiryRes] = await Promise.all([
    supabase.from("customers").select("id, full_name, phone").is("deleted_at", null).order("full_name").limit(200),
    supabase.from("halls").select("id, name, capacity").eq("is_active", true).is("deleted_at", null).order("name"),
    supabase.from("packages").select("id, name, base_price").eq("is_active", true).is("deleted_at", null).order("name"),
    sp.enquiry
      ? supabase.from("enquiries").select("id, customer_id, event_type, event_date, hall_id, guest_count, requirements").eq("id", sp.enquiry).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const halls = hallsRes.data ?? [];
  const enq = enquiryRes.data;

  return (
    <>
      <PageHeader
        title={enq ? "Convert enquiry to booking" : "New booking"}
        subtitle="Confirmed bookings enforce hall conflict & buffer validation at the database level."
      />
      <Card className="max-w-3xl">
        {!halls.length ? (
          <EmptyState
            title="No active halls configured"
            hint="Add a hall in Settings before creating a booking."
            action={{ href: "/admin/settings", label: "Go to Settings" }}
          />
        ) : !customersRes.data?.length ? (
          <EmptyState
            title="No customers yet"
            hint="Create an enquiry first so the customer profile exists."
            action={{ href: "/admin/enquiries/new", label: "Add Enquiry" }}
          />
        ) : (
          <BookingForm
            customers={(customersRes.data ?? []).map((c) => ({ id: c.id, label: `${c.full_name} (${c.phone})` }))}
            halls={halls.map((h) => ({ id: h.id, label: h.capacity ? `${h.name} (${h.capacity} guests)` : h.name }))}
            packages={packagesRes.data ?? []}
            prefill={
              enq
                ? {
                    enquiry_id: enq.id,
                    customer_id: enq.customer_id,
                    event_category: enq.event_type,
                    event_date: enq.event_date ?? undefined,
                    hall_id: enq.hall_id ?? undefined,
                    guest_count: enq.guest_count,
                    notes: enq.requirements,
                  }
                : {
                    event_date: sp.date,
                    hall_id: sp.hall,
                    customer_id: sp.customer,
                  }
            }
          />
        )}
      </Card>
      <div className="mt-4">
        <Link href="/admin/bookings" className={btn.secondary}>Back to bookings</Link>
      </div>
    </>
  );
}
