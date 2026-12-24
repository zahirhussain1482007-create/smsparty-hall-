"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { normalisePhone } from "@/lib/validation";

export type StaffBookingPayload = {
  customer_name: string;
  phone: string;
  email?: string;
  address?: string;
  event_type: string;
  event_date: string;
  start_time: string;
  end_time: string;
  hall_id: string;
  guest_count?: number | null;
  requirements?: string;
  booking_mode: "confirmed" | "provisional" | "special" | "enquiry";
  total_amount: number;
  advance_amount: number;
  payment_mode: string;
  notes?: string;
  services: {
    category: string;
    vendor_id: string;
    agreed_amount: number | null;
  }[];
  schedule_reminder?: boolean;
  reminder_date?: string;
  reminder_time?: string;
  reminder_description?: string;
};

export async function createStaffBookingAction(
  payload: StaffBookingPayload,
): Promise<{ ok: boolean; error?: string; bookingId?: string; bookingNo?: number; status?: string }> {
  const me = await requireStaff();
  const supabase = await createClient();

  const phone = normalisePhone(payload.phone);
  if (!payload.customer_name.trim() || phone.length !== 10) {
    return { ok: false, error: "Enter a valid customer name and 10-digit mobile number." };
  }
  if (!payload.hall_id || !payload.event_date || !payload.event_type) {
    return { ok: false, error: "Hall, event type, and event date are required." };
  }

  // 1. Reuse existing customer by phone or create a new one
  const { data: existingCust } = await supabase
    .from("customers")
    .select("id")
    .eq("phone", phone)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();

  let customerId = existingCust?.id;
  if (!customerId) {
    const { data: newCust, error: ce } = await supabase
      .from("customers")
      .insert({
        full_name: payload.customer_name.trim(),
        phone,
        email: payload.email?.trim() || null,
        address: payload.address?.trim() || null,
        created_by: me.id,
      })
      .select("id")
      .single();
    if (ce || !newCust) return { ok: false, error: ce?.message ?? "Failed to save customer." };
    customerId = newCust.id;
  } else if (payload.email || payload.address) {
    await supabase
      .from("customers")
      .update({
        ...(payload.email?.trim() ? { email: payload.email.trim() } : {}),
        ...(payload.address?.trim() ? { address: payload.address.trim() } : {}),
      })
      .eq("id", customerId);
  }

  // 2. Always create linked enquiry record for CRM traceability
  const { data: enq, error: ee } = await supabase
    .from("enquiries")
    .insert({
      customer_id: customerId,
      event_type: payload.event_type,
      event_date: payload.event_date,
      hall_id: payload.hall_id,
      guest_count: payload.guest_count || null,
      requirements: payload.requirements?.trim() || null,
      assigned_to: me.id,
      source: "walk_in",
      status: payload.booking_mode === "enquiry" ? "follow_up" : "converted",
      created_by: me.id,
    })
    .select("id")
    .single();
  if (ee || !enq) return { ok: false, error: ee?.message ?? "Failed to create enquiry." };

  const startAt = new Date(`${payload.event_date}T${payload.start_time || "09:00"}`).toISOString();
  const endAt = new Date(`${payload.event_date}T${payload.end_time || "22:00"}`).toISOString();
  if (new Date(endAt) <= new Date(startAt)) {
    return { ok: false, error: "End time must be after start time." };
  }

  const { data: settings } = await supabase
    .from("app_settings")
    .select("hold_expiry_hours, setup_buffer_minutes, cleanup_buffer_minutes")
    .eq("id", true)
    .maybeSingle();

  let bookingId: string | undefined;
  let bookingNo: number | undefined;
  let savedStatus = payload.booking_mode === "enquiry" ? "HOLD" : "CONFIRMED";

  if (payload.booking_mode === "enquiry") {
    // Create expiring temporary hold so the slot shows Yellow on the calendar
    const hours = settings?.hold_expiry_hours ?? 48;
    const { error: he } = await supabase.from("booking_holds").insert({
      hall_id: payload.hall_id,
      enquiry_id: enq.id,
      customer_id: customerId,
      start_at: startAt,
      end_at: endAt,
      expires_at: new Date(Date.now() + hours * 3_600_000).toISOString(),
      created_by: me.id,
    });
    if (he) return { ok: false, error: he.message };
  } else {
    if (payload.total_amount < 0 || payload.advance_amount < 0 || payload.advance_amount > payload.total_amount) {
      return { ok: false, error: "Advance amount cannot exceed total agreed amount." };
    }

    const setup = settings?.setup_buffer_minutes ?? 60;
    const cleanup = settings?.cleanup_buffer_minutes ?? 60;
    const blockStart = new Date(new Date(startAt).getTime() - setup * 60_000).toISOString();
    const blockEnd = new Date(new Date(endAt).getTime() + cleanup * 60_000).toISOString();
    const dbStatus = payload.booking_mode === "provisional" ? "provisional" : "confirmed";

    if (dbStatus === "confirmed") {
      const { data: conflicts } = await supabase
        .from("bookings")
        .select("id, booking_no")
        .eq("hall_id", payload.hall_id)
        .eq("status", "confirmed")
        .is("deleted_at", null)
        .lt("block_start", blockEnd)
        .gt("block_end", blockStart);
      if (conflicts?.length) {
        return {
          ok: false,
          error: `Hall conflict: already booked (#${conflicts[0].booking_no}) including ${setup}m setup / ${cleanup}m cleanup buffer.`,
        };
      }
    }

    const notesText = [
      payload.booking_mode === "special" ? "[Special Event / Reserved]" : "",
      payload.requirements?.trim() || "",
      payload.notes?.trim() || "",
    ]
      .filter(Boolean)
      .join("\n");

    const { data: booking, error: be } = await supabase
      .from("bookings")
      .insert({
        customer_id: customerId,
        enquiry_id: enq.id,
        hall_id: payload.hall_id,
        event_category: payload.event_type,
        start_at: startAt,
        end_at: endAt,
        setup_buffer_minutes: setup,
        cleanup_buffer_minutes: cleanup,
        block_start: blockStart,
        block_end: blockEnd,
        guest_count: payload.guest_count || null,
        total_amount: payload.total_amount,
        status: dbStatus,
        notes: notesText || null,
        created_by: me.id,
      })
      .select("id, booking_no")
      .single();

    if (be || !booking) {
      if (be?.code === "23P01") {
        return { ok: false, error: "Slot conflict: another confirmed booking or active hold overlaps this time." };
      }
      return { ok: false, error: be?.message ?? "Failed to create booking." };
    }
    bookingId = booking.id;
    bookingNo = booking.booking_no;
    savedStatus = dbStatus.toUpperCase();

    // 3. Record advance payment via atomic RPC
    if (payload.advance_amount > 0) {
      const { error: pe } = await supabase.rpc("record_payment", {
        p_booking: booking.id,
        p_kind: "advance",
        p_amount: payload.advance_amount,
        p_mode: payload.payment_mode || "upi",
        p_txn_date: new Date().toISOString().slice(0, 10),
        p_reference: null,
        p_notes: "Advance recorded via Staff Calendar",
      });
      if (pe) return { ok: false, error: `Booking #${booking.booking_no} saved, but payment failed: ${pe.message}` };
    }

    // 4. Save selected existing vendors against the booking
    for (const svc of payload.services) {
      if (!svc.vendor_id) continue;
      const { data: vendor } = await supabase
        .from("vendors")
        .select("commission_type, commission_rate, commission_fixed")
        .eq("id", svc.vendor_id)
        .maybeSingle();

      const { data: ref } = await supabase
        .from("vendor_referrals")
        .insert({
          booking_id: booking.id,
          customer_id: customerId,
          vendor_id: svc.vendor_id,
          category: svc.category,
          referred_by: me.id,
        })
        .select("id")
        .single();

      await supabase.from("vendor_assignments").upsert(
        {
          booking_id: booking.id,
          vendor_id: svc.vendor_id,
          requirements: `${svc.category.replace("_", " ")}${svc.agreed_amount != null ? ` — Agreed ₹${svc.agreed_amount}` : ""}`,
        },
        { onConflict: "booking_id,vendor_id" },
      );

      if (ref) {
        const cType = vendor?.commission_type ?? "none";
        const expected =
          cType === "percentage" && svc.agreed_amount != null && vendor?.commission_rate != null
            ? Math.round(((svc.agreed_amount * Number(vendor.commission_rate)) / 100) * 100) / 100
            : cType === "fixed"
              ? vendor?.commission_fixed ?? null
              : null;
        await supabase.from("vendor_commissions").insert({
          referral_id: ref.id,
          deal_amount: svc.agreed_amount,
          commission_type: cType,
          agreed_rate: vendor?.commission_rate ?? null,
          agreed_fixed: vendor?.commission_fixed ?? null,
          expected_amount: expected,
          status: cType === "none" ? "not_agreed" : "agreed",
        });
      }
    }
  }

  // 5. Optional follow-up reminder
  if (payload.schedule_reminder && payload.reminder_date) {
    await supabase.from("tasks").insert({
      customer_id: customerId,
      enquiry_id: enq.id,
      title: `Follow up: ${payload.customer_name.trim()} (${payload.event_type})`,
      description: payload.reminder_description?.trim() || null,
      assigned_to: me.id,
      due_at: new Date(`${payload.reminder_date}T${payload.reminder_time || "10:00"}`).toISOString(),
      priority: "medium",
      created_by: me.id,
    });
  }

  revalidatePath("/staff");
  revalidatePath("/staff/reminders");
  revalidatePath("/staff/payments");
  revalidatePath("/admin");
  revalidatePath("/admin/calendar");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/reports");
  revalidatePath("/admin", "layout");
  return { ok: true, bookingId, bookingNo, status: savedStatus };
}

export async function confirmStaffBooking(bookingId: string): Promise<{ ok: boolean; error?: string }> {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from("bookings").update({ status: "confirmed" }).eq("id", bookingId);
  if (error) {
    return {
      ok: false,
      error: error.code === "23P01" ? "Cannot confirm: overlapping confirmed booking or active hold exists." : error.message,
    };
  }
  revalidatePath("/staff");
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function releaseStaffHold(holdId: string) {
  await requireStaff();
  const supabase = await createClient();
  await supabase.from("booking_holds").update({ released_at: new Date().toISOString() }).eq("id", holdId);
  revalidatePath("/staff");
  revalidatePath("/admin/calendar");
}
