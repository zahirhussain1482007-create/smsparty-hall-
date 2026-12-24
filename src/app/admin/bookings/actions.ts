"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";

export type BookingFormState = {
  error?: string;
};

export async function createBooking(_: BookingFormState | undefined, formData: FormData): Promise<BookingFormState> {
  const me = await requireAdmin();
  const supabase = await createClient();

  const customer_id = String(formData.get("customer_id") ?? "");
  const enquiry_id = String(formData.get("enquiry_id") ?? "") || null;
  const hall_id = String(formData.get("hall_id") ?? "");
  const event_category = String(formData.get("event_category") ?? "").trim();
  const event_date = String(formData.get("event_date") ?? "");
  const start_time = String(formData.get("start_time") ?? "09:00");
  const end_time = String(formData.get("end_time") ?? "22:00");
  const guest_count = Number(formData.get("guest_count")) || null;
  const package_id = String(formData.get("package_id") ?? "") || null;
  const total_amount = Number(formData.get("total_amount"));
  const status = String(formData.get("status") ?? "provisional");
  const advance_amount = Number(formData.get("advance_amount")) || 0;
  const payment_mode = String(formData.get("payment_mode") ?? "upi");
  const payment_reference = String(formData.get("payment_reference") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!customer_id || !hall_id || !event_category || !event_date || Number.isNaN(total_amount) || total_amount < 0) {
    return { error: "Please fill in customer, hall, event category, date, and agreed amount." };
  }

  const start_at = new Date(`${event_date}T${start_time}`).toISOString();
  const end_at = new Date(`${event_date}T${end_time}`).toISOString();
  if (new Date(end_at) <= new Date(start_at)) {
    return { error: "End time must be after start time." };
  }
  if (advance_amount > total_amount) {
    return { error: "Advance received cannot exceed the total agreed amount." };
  }

  const { data: settings } = await supabase
    .from("app_settings")
    .select("setup_buffer_minutes, cleanup_buffer_minutes")
    .eq("id", true)
    .maybeSingle();
  const setup = settings?.setup_buffer_minutes ?? 60;
  const cleanup = settings?.cleanup_buffer_minutes ?? 60;

  const blockStart = new Date(new Date(start_at).getTime() - setup * 60_000).toISOString();
  const blockEnd = new Date(new Date(end_at).getTime() + cleanup * 60_000).toISOString();

  if (status === "confirmed") {
    const { data: conflicts } = await supabase
      .from("bookings")
      .select("id, booking_no")
      .eq("hall_id", hall_id)
      .eq("status", "confirmed")
      .is("deleted_at", null)
      .lt("block_start", blockEnd)
      .gt("block_end", blockStart);

    if (conflicts?.length) {
      return { error: `Hall is already booked for this slot (including ${setup}m setup / ${cleanup}m cleanup buffer).` };
    }
  }

  const { data: booking, error } = await supabase
    .from("bookings")
    .insert({
      customer_id,
      enquiry_id,
      hall_id,
      event_category,
      start_at,
      end_at,
      setup_buffer_minutes: setup,
      cleanup_buffer_minutes: cleanup,
      block_start: blockStart,
      block_end: blockEnd,
      guest_count,
      package_id,
      total_amount,
      status: ["provisional", "confirmed"].includes(status) ? status : "provisional",
      notes,
      created_by: me.id,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23P01") {
      return { error: "Booking conflict: this hall is already confirmed or on hold for that time slot." };
    }
    return { error: error.message };
  }

  if (enquiry_id) {
    await supabase.from("enquiries").update({ status: "converted" }).eq("id", enquiry_id);
    await supabase.from("enquiry_notes").insert({
      enquiry_id,
      customer_id,
      author_id: me.id,
      body: "Enquiry converted to booking.",
      kind: "status_change",
    });
  }

  if (advance_amount > 0) {
    await supabase.rpc("record_payment", {
      p_booking: booking.id,
      p_kind: "advance",
      p_amount: advance_amount,
      p_mode: payment_mode,
      p_txn_date: new Date().toISOString().slice(0, 10),
      p_reference: payment_reference,
      p_notes: "Initial advance on booking creation",
    });
  }

  revalidatePath("/admin", "layout");
  redirect(`/admin/bookings/${booking.id}`);
}

export async function updateBookingStatus(bookingId: string, status: string) {
  await requireAdmin();
  if (!["provisional", "confirmed", "completed", "cancelled"].includes(status)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("bookings").update({ status }).eq("id", bookingId);
  if (error) {
    redirect(`/admin/bookings/${bookingId}?err=${encodeURIComponent(error.code === "23P01" ? "Cannot confirm: hall already has a confirmed booking or active hold in this slot." : error.message)}`);
  }
  revalidatePath(`/admin/bookings/${bookingId}`);
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/calendar");
  revalidatePath("/admin");
}

export async function createHold(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const hall_id = String(formData.get("hall_id") ?? "");
  const customer_id = String(formData.get("customer_id") ?? "") || null;
  const event_date = String(formData.get("event_date") ?? "");
  const start_time = String(formData.get("start_time") ?? "09:00");
  const end_time = String(formData.get("end_time") ?? "22:00");
  if (!hall_id || !event_date) return;

  const { data: settings } = await supabase.from("app_settings").select("hold_expiry_hours").eq("id", true).maybeSingle();
  const hours = settings?.hold_expiry_hours ?? 48;
  const expires_at = new Date(Date.now() + hours * 3_600_000).toISOString();

  await supabase.from("booking_holds").insert({
    hall_id,
    customer_id,
    start_at: new Date(`${event_date}T${start_time}`).toISOString(),
    end_at: new Date(`${event_date}T${end_time}`).toISOString(),
    expires_at,
    created_by: me.id,
  });

  revalidatePath("/admin/calendar");
}

export async function releaseHold(holdId: string) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("booking_holds").update({ released_at: new Date().toISOString() }).eq("id", holdId);
  revalidatePath("/admin/calendar");
}
