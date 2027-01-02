"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { normalisePhone } from "@/lib/validation";
import {
  areAllFloorsBooked,
  calculateBookingTotals,
  DEFAULT_ROOM_PRICING,
  encodeAllocationMeta,
  expandCoupledFloorIds,
  getComplimentaryRooms,
  sessionToTimes,
  type BookingSession,
} from "@/lib/booking-pricing";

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
  const todayYmd = new Date().toLocaleDateString("en-CA");
  if (event_date < todayYmd) {
    return { error: "Past dates cannot be booked. Please select today or a future date." };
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
  revalidatePath("/admin/expenses");
  revalidatePath("/admin/expenses/functions");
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

export async function editAdminBookingAction(payload: {
  booking_id: string;
  customer_id: string;
  customer_name: string;
  phone: string;
  email?: string;
  event_type: string;
  event_date: string;
  session: BookingSession;
  floor_ids: string[];
  guest_count?: number | null;
  ac_rooms: number;
  non_ac_rooms: number;
  other_charges: number;
  discount_amount: number;
  vendor_ids: string[];
  notes?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const me = await requireAdmin();
  const supabase = await createClient();

  const phone = normalisePhone(payload.phone);
  if (!payload.customer_name.trim() || phone.length !== 10) {
    return { ok: false, error: "Valid customer name and 10-digit phone are required." };
  }
  const [{ data: allFloorsRes }, { data: settings }] = await Promise.all([
    supabase.from("floors").select("id, code, name, base_rate, sort_order").eq("is_active", true),
    supabase
      .from("app_settings")
      .select("setup_buffer_minutes, cleanup_buffer_minutes, ac_room_price, non_ac_room_price, two_room_event_types")
      .eq("id", true)
      .maybeSingle(),
  ]);

  const allFloors = (allFloorsRes ?? []).map((f) => ({ ...f, base_rate: Number(f.base_rate) }));
  const uniqueFloorIds = expandCoupledFloorIds(payload.floor_ids, allFloors);
  if (uniqueFloorIds.length === 0) {
    return { ok: false, error: "Select at least 1 floor." };
  }
  const floorRows = allFloors.filter((f) => uniqueFloorIds.includes(f.id));
  if (floorRows.length !== uniqueFloorIds.length) {
    return { ok: false, error: "Invalid floor selection." };
  }

  const sessionsToBook: ("morning" | "evening")[] =
    payload.session === "both" ? ["morning", "evening"] : [payload.session];

  // Check floor/session availability excluding this booking
  const { data: conflicts } = await supabase
    .from("booking_floors")
    .select("floor_id, session, floors(name)")
    .eq("event_date", payload.event_date)
    .eq("is_confirmed", true)
    .neq("booking_id", payload.booking_id)
    .in("floor_id", uniqueFloorIds)
    .in("session", sessionsToBook);

  if (conflicts?.length) {
    const fname = (conflicts[0].floors as unknown as { name: string } | null)?.name ?? "Floor";
    return { ok: false, error: `${fname} is already booked for ${conflicts[0].session} session on ${payload.event_date}.` };
  }

  const acPrice = Number(settings?.ac_room_price ?? DEFAULT_ROOM_PRICING.ac_room_price);
  const nonAcPrice = Number(settings?.non_ac_room_price ?? DEFAULT_ROOM_PRICING.non_ac_room_price);
  const twoRoomEvents = settings?.two_room_event_types ?? DEFAULT_ROOM_PRICING.two_room_event_types;

  const allBooked = areAllFloorsBooked(uniqueFloorIds, allFloors);
  const complimentaryRooms = getComplimentaryRooms(payload.event_type, twoRoomEvents, allBooked);
  const acRooms = Math.max(0, Math.floor(payload.ac_rooms || 0));
  const nonAcRooms = Math.max(0, Math.floor(payload.non_ac_rooms || 0));
  const discount = Math.max(0, payload.discount_amount || 0);

  const totals = calculateBookingTotals({
    selectedFloors: floorRows.map((f) => ({ base_rate: Number(f.base_rate) })),
    session: payload.session,
    acRooms,
    nonAcRooms,
    acRoomPrice: acPrice,
    nonAcRoomPrice: nonAcPrice,
    otherCharges: Math.max(0, payload.other_charges || 0),
    discount,
  });

  if (discount > totals.subtotal) {
    return { ok: false, error: "Discount cannot exceed subtotal." };
  }

  // Update customer
  await supabase
    .from("customers")
    .update({
      full_name: payload.customer_name.trim(),
      phone,
      email: payload.email?.trim() || null,
    })
    .eq("id", payload.customer_id);

  const times = sessionToTimes(payload.session);
  const startAt = new Date(`${payload.event_date}T${times.start}`).toISOString();
  const endAt = new Date(`${payload.event_date}T${times.end}`).toISOString();
  const setup = settings?.setup_buffer_minutes ?? 60;
  const cleanup = settings?.cleanup_buffer_minutes ?? 60;

  const { error: ue } = await supabase
    .from("bookings")
    .update({
      event_category: payload.event_type,
      start_at: startAt,
      end_at: endAt,
      block_start: new Date(new Date(startAt).getTime() - setup * 60_000).toISOString(),
      block_end: new Date(new Date(endAt).getTime() + cleanup * 60_000).toISOString(),
      guest_count: payload.guest_count || null,
      session_type: payload.session,
      uses_floor_allocation: true,
      hall_charges: totals.hallCharges,
      room_charges: totals.roomCharges,
      other_charges: totals.otherCharges,
      subtotal_amount: totals.subtotal,
      discount_amount: totals.discount,
      complimentary_rooms: complimentaryRooms,
      ac_rooms: acRooms,
      non_ac_rooms: nonAcRooms,
      total_amount: totals.finalAmount,
      notes: payload.notes?.trim() || null,
    })
    .eq("id", payload.booking_id);

  if (ue) {
    const isMissingCol = ue.code === "PGRST204" || ue.code === "42703" || ue.message.includes("column");
    if (!isMissingCol) return { ok: false, error: ue.message };

    const allocTag = encodeAllocationMeta({
      session: payload.session,
      floorIds: floorRows.map((f) => f.id),
      floorNames: floorRows.map((f) => f.name),
      complimentaryRooms,
      acRooms,
      nonAcRooms,
    });
    const fallbackNotes = [payload.notes?.trim() || "", allocTag].filter(Boolean).join("\n");
    const { error: baseErr } = await supabase
      .from("bookings")
      .update({
        event_category: payload.event_type,
        start_at: startAt,
        end_at: endAt,
        block_start: new Date(new Date(startAt).getTime() - setup * 60_000).toISOString(),
        block_end: new Date(new Date(endAt).getTime() + cleanup * 60_000).toISOString(),
        guest_count: payload.guest_count || null,
        total_amount: totals.finalAmount,
        notes: fallbackNotes,
      })
      .eq("id", payload.booking_id);
    if (baseErr) return { ok: false, error: baseErr.message };
  } else {
    // Replace floor allocations when 0004 columns exist
    await supabase.from("booking_floors").delete().eq("booking_id", payload.booking_id);
    const floorAllocRows = sessionsToBook.flatMap((sess) =>
      floorRows.map((f) => ({
        booking_id: payload.booking_id,
        floor_id: f.id,
        event_date: payload.event_date,
        session: sess,
        rate: Number(f.base_rate),
        is_confirmed: true,
      })),
    );
    const { error: bfe } = await supabase.from("booking_floors").insert(floorAllocRows);
    if (bfe) return { ok: false, error: bfe.message };
  }

  // Sync vendor assignments (preserve existing vendor_agreements financial terms!)
  const uniqueVendorIds = Array.from(new Set(payload.vendor_ids.filter(Boolean)));
  await supabase.from("vendor_assignments").delete().eq("booking_id", payload.booking_id);
  for (const vid of uniqueVendorIds) {
    const { data: v } = await supabase.from("vendors").select("category").eq("id", vid).maybeSingle();
    if (!v) continue;
    await supabase.from("vendor_assignments").insert({
      booking_id: payload.booking_id,
      vendor_id: vid,
      requirements: `${v.category.replace("_", " ")} (${payload.session} session)`,
    });
    await supabase.from("vendor_agreements").upsert(
      {
        vendor_id: vid,
        booking_id: payload.booking_id,
        customer_id: payload.customer_id,
        service_category: v.category,
      },
      { onConflict: "vendor_id,booking_id", ignoreDuplicates: true },
    );
  }

  // Update booking confirmation receipt snapshot
  await supabase.rpc("issue_booking_receipt", { p_booking: payload.booking_id });

  // Audit note if booking had enquiry
  const { data: bRow } = await supabase.from("bookings").select("enquiry_id").eq("id", payload.booking_id).maybeSingle();
  if (bRow?.enquiry_id) {
    await supabase.from("enquiry_notes").insert({
      enquiry_id: bRow.enquiry_id,
      customer_id: payload.customer_id,
      author_id: me.id,
      body: `Booking details updated by Admin (Final Amount ₹${totals.finalAmount}).`,
      kind: "note",
    });
  }

  revalidatePath(`/admin/bookings/${payload.booking_id}`);
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/calendar");
  revalidatePath("/admin/enquiries");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/payments/history");
  revalidatePath("/admin/reports");
  revalidatePath("/admin/expenses");
  revalidatePath("/admin/expenses/functions");
  revalidatePath("/admin");
  revalidatePath("/staff");

  return { ok: true };
}

function revalidateBookingAndOrderPaths(bookingId: string, enquiryId?: string | null) {
  revalidatePath("/admin");
  revalidatePath("/admin/calendar");
  revalidatePath("/admin/bookings");
  revalidatePath(`/admin/bookings/${bookingId}`);
  revalidatePath("/admin/enquiries");
  if (enquiryId) {
    revalidatePath(`/admin/enquiries/${enquiryId}`);
  }
  revalidatePath("/admin/payments");
  revalidatePath("/admin/payments/history");
  revalidatePath("/admin/reports");
  revalidatePath("/admin/expenses");
  revalidatePath("/admin/expenses/functions");
  revalidatePath("/staff");
}

export async function cancelBookingWithRefundAction(input: {
  bookingId: string;
  refundApplicable: boolean;
  refundAmount: number;
  refundMode?: string;
  reason?: string;
}): Promise<{ ok: boolean; error?: string; enquiryId?: string | null }> {
  const me = await requireAdmin();
  const supabase = await createClient();

  const cleanReason = input.reason?.trim() || null;
  const requestedRefund = input.refundApplicable ? Math.max(0, Number(input.refundAmount) || 0) : 0;

  if (input.refundApplicable && requestedRefund <= 0) {
    return { ok: false, error: "Please enter a refund amount greater than ₹0, or select No Refund." };
  }

  // Primary path: atomic Postgres RPC (migration 0012)
  const { data: rpcData, error: rpcError } = await supabase.rpc("cancel_booking_with_refund", {
    p_booking_id: input.bookingId,
    p_refund_applicable: input.refundApplicable,
    p_refund_amount: requestedRefund,
    p_reason: cleanReason,
  });

  const isMissingRpc =
    !!rpcError &&
    (rpcError.code === "PGRST202" ||
      rpcError.code === "42883" ||
      rpcError.message.toLowerCase().includes("cancel_booking_with_refund"));

  if (!rpcError) {
    const enquiryId = (rpcData as { enquiry_id?: string | null } | null)?.enquiry_id ?? null;
    if (input.refundApplicable && requestedRefund > 0) {
      const refRes = await markBookingRefundCompletedAction(input.bookingId, input.refundMode || "upi");
      if (!refRes.ok) {
        return { ok: false, error: refRes.error ?? "Booking cancelled, but refund processing failed." };
      }
    }
    revalidateBookingAndOrderPaths(input.bookingId, enquiryId);
    return { ok: true, enquiryId };
  }

  if (!isMissingRpc) {
    return { ok: false, error: rpcError.message };
  }

  // Fallback path if 0012_booking_cancellation_refund.sql hasn't been executed yet
  const { data: booking, error: fetchErr } = await supabase
    .from("bookings")
    .select("id, booking_no, customer_id, enquiry_id, status, total_amount, start_at, event_category")
    .eq("id", input.bookingId)
    .is("deleted_at", null)
    .maybeSingle();

  if (fetchErr || !booking) {
    return { ok: false, error: fetchErr?.message ?? "Booking not found." };
  }
  if (booking.status === "cancelled") {
    return { ok: false, error: "This booking has already been cancelled." };
  }

  const { data: balRow } = await supabase
    .from("booking_balances")
    .select("net_received")
    .eq("booking_id", input.bookingId)
    .maybeSingle();

  const amountPaid = Number(balRow?.net_received ?? 0);
  if (requestedRefund > amountPaid) {
    return {
      ok: false,
      error: `Refund amount (₹${requestedRefund.toLocaleString("en-IN")}) cannot exceed amount paid (₹${amountPaid.toLocaleString("en-IN")}).`,
    };
  }

  const nonRefundable = Math.max(0, Number(booking.total_amount ?? 0) - requestedRefund);
  const refundStatus = "no_refund";
  const nowIso = new Date().toISOString();

  const { error: updErr } = await supabase
    .from("bookings")
    .update({
      status: "cancelled",
      cancellation_date: nowIso,
      cancellation_reason: cleanReason,
      refund_applicable: input.refundApplicable && requestedRefund > 0,
      refund_amount: requestedRefund,
      non_refundable_amount: nonRefundable,
      refund_status: refundStatus,
      cancelled_by: me.id,
    })
    .eq("id", input.bookingId);

  if (updErr) {
    // Minimal fallback if new columns don't exist yet
    const { error: minUpdErr } = await supabase
      .from("bookings")
      .update({ status: "cancelled" })
      .eq("id", input.bookingId);
    if (minUpdErr) return { ok: false, error: minUpdErr.message };
  }

  // Release floor/session allocations without deleting the booking row
  await supabase.from("booking_floors").delete().eq("booking_id", input.bookingId);

  let targetEnquiryId = booking.enquiry_id as string | null;
  if (targetEnquiryId) {
    const { error: enqUpdErr } = await supabase
      .from("enquiries")
      .update({
        status: "lost",
        booking_status: "cancelled",
        original_booking_amount: Number(booking.total_amount ?? 0),
        refund_amount: requestedRefund,
        non_refundable_amount: nonRefundable,
        cancellation_date: nowIso,
        cancellation_reason: cleanReason,
        refund_status: refundStatus,
        updated_at: nowIso,
      })
      .eq("id", targetEnquiryId);

    if (enqUpdErr) {
      await supabase
        .from("enquiries")
        .update({ status: "lost", updated_at: nowIso })
        .eq("id", targetEnquiryId);
    }
  } else {
    const { data: newEnq } = await supabase
      .from("enquiries")
      .insert({
        customer_id: booking.customer_id,
        event_type: booking.event_category,
        event_date: booking.start_at ? booking.start_at.slice(0, 10) : null,
        status: "lost",
        booking_status: "cancelled",
        original_booking_amount: Number(booking.total_amount ?? 0),
        refund_amount: requestedRefund,
        non_refundable_amount: nonRefundable,
        cancellation_date: nowIso,
        cancellation_reason: cleanReason,
        refund_status: refundStatus,
      })
      .select("id")
      .maybeSingle();

    if (newEnq?.id) {
      targetEnquiryId = newEnq.id;
      await supabase.from("bookings").update({ enquiry_id: newEnq.id }).eq("id", input.bookingId);
    }
  }

  if (targetEnquiryId) {
    await supabase.from("enquiry_notes").insert({
      enquiry_id: targetEnquiryId,
      author_id: me.id,
      body: `Booking #${booking.booking_no} cancelled. Refund: ₹${requestedRefund.toLocaleString("en-IN")} (${refundStatus ?? "not yet processed"}). Non-refundable: ₹${nonRefundable.toLocaleString("en-IN")}.${cleanReason ? ` Reason: ${cleanReason}` : ""}`,
      kind: "note",
    });
  }

  if (input.refundApplicable && requestedRefund > 0) {
    const refRes = await markBookingRefundCompletedAction(input.bookingId, input.refundMode || "upi");
    if (!refRes.ok) {
      return { ok: false, error: refRes.error ?? "Booking cancelled, but refund processing failed." };
    }
  }

  revalidateBookingAndOrderPaths(input.bookingId, targetEnquiryId);
  return { ok: true, enquiryId: targetEnquiryId };
}

export async function markBookingRefundCompletedAction(
  bookingId: string,
  refundMode: string = "bank_transfer",
): Promise<{ ok: boolean; error?: string }> {
  const me = await requireAdmin();
  const supabase = await createClient();
  const safeMode = ["upi", "bank_transfer", "card", "cash", "cheque", "other"].includes(refundMode)
    ? refundMode
    : "bank_transfer";

  // Primary path: atomic Postgres RPC (migration 0013)
  const { data: rpcData, error: rpcError } = await supabase.rpc("process_booking_refund", {
    p_booking_id: bookingId,
    p_mode: safeMode,
  });

  const isMissingRpc =
    !!rpcError &&
    (rpcError.code === "PGRST202" ||
      rpcError.code === "42883" ||
      rpcError.message.toLowerCase().includes("process_booking_refund"));

  if (!rpcError) {
    const { data: bRow } = await supabase.from("bookings").select("enquiry_id").eq("id", bookingId).maybeSingle();
    revalidateBookingAndOrderPaths(bookingId, bRow?.enquiry_id);
    void rpcData;
    return { ok: true };
  }

  if (!isMissingRpc) {
    return { ok: false, error: rpcError.message };
  }

  // Fallback path if 0013 hasn't been executed yet
  const { data: booking, error: fetchErr } = await supabase
    .from("bookings")
    .select("id, booking_no, enquiry_id, status, refund_amount, refund_status, total_amount, non_refundable_amount")
    .eq("id", bookingId)
    .maybeSingle();

  if (fetchErr || !booking) {
    return { ok: false, error: fetchErr?.message ?? "Booking not found." };
  }
  if (booking.status !== "cancelled") {
    return { ok: false, error: "Only cancelled bookings can have their refund marked as completed." };
  }
  if (booking.refund_status === "refund_completed") {
    return { ok: false, error: "Refund has already been marked as completed." };
  }

  const refundAmt = Number(booking.refund_amount ?? 0);
  if (refundAmt <= 0) {
    return { ok: false, error: "Refund amount is ₹0." };
  }

  // Prevent duplicate refund transactions
  const { data: existingRefund } = await supabase
    .from("payments")
    .select("id")
    .eq("booking_id", bookingId)
    .eq("kind", "refund")
    .limit(1)
    .maybeSingle();

  if (existingRefund) {
    return { ok: false, error: "A refund transaction has already been recorded for this booking." };
  }

  const { error: payErr } = await supabase.rpc("record_payment", {
    p_booking: bookingId,
    p_kind: "refund",
    p_amount: refundAmt,
    p_mode: safeMode,
    p_txn_date: new Date().toISOString().slice(0, 10),
    p_reference: "REFUND-COMPLETED",
    p_notes: `Cancellation refund completed for Booking #${booking.booking_no}`,
  });
  if (payErr) {
    return { ok: false, error: payErr.message };
  }

  const nowIso = new Date().toISOString();
  const { error: updErr } = await supabase
    .from("bookings")
    .update({
      refund_status: "refund_completed",
      refund_completed_at: nowIso,
    })
    .eq("id", bookingId);

  if (updErr) {
    return { ok: false, error: updErr.message };
  }

  if (booking.enquiry_id) {
    await supabase
      .from("enquiries")
      .update({
        refund_status: "refund_completed",
        updated_at: nowIso,
      })
      .eq("id", booking.enquiry_id);

    await supabase.from("enquiry_notes").insert({
      enquiry_id: booking.enquiry_id,
      author_id: me.id,
      body: `Refund of ₹${refundAmt.toLocaleString("en-IN")} marked as Refund Completed for Booking #${booking.booking_no}.`,
      kind: "note",
    });
  }

  await supabase.from("booking_cancellation_logs").insert({
    booking_id: bookingId,
    enquiry_id: booking.enquiry_id,
    action: "refund_completed",
    original_amount: Number(booking.total_amount ?? 0),
    refund_amount: refundAmt,
    non_refundable_amount: Number(booking.non_refundable_amount ?? 0),
    refund_status: "refund_completed",
    reason: "Admin marked refund as completed",
    actor_id: me.id,
  });

  revalidateBookingAndOrderPaths(bookingId, booking.enquiry_id);
  return { ok: true };
}
