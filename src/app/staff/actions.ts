"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { normalisePhone } from "@/lib/validation";
import {
  areAllFloorsBooked,
  calculateBookingTotals,
  DEFAULT_FLOORS,
  DEFAULT_ROOM_PRICING,
  encodeAllocationMeta,
  expandCoupledFloorIds,
  getComplimentaryRooms,
  sessionToTimes,
  type BookingSession,
} from "@/lib/booking-pricing";

export type StaffBookingPayload = {
  customer_name: string;
  phone: string;
  email?: string;
  address?: string;
  event_type: string;
  event_date: string;
  session: BookingSession;
  hall_id: string;
  floor_ids: string[];
  guest_count?: number | null;
  requirements?: string;
  ac_rooms: number;
  non_ac_rooms: number;
  other_charges?: number;
  discount_amount?: number;
  booking_date?: string;
  advance_amount: number;
  advance_payment_date?: string;
  payment_mode: string;
  payment_reference?: string;
  notes?: string;
  vendor_ids: string[];
  schedule_reminder?: boolean;
  reminder_date?: string;
  reminder_time?: string;
  reminder_description?: string;
};

export async function createStaffBookingAction(
  payload: StaffBookingPayload,
): Promise<{
  ok: boolean;
  error?: string;
  bookingId?: string;
  bookingNo?: number;
  bookingReceiptId?: string;
  bookingReceiptNo?: string;
  status?: string;
  finalAmount?: number;
  sessionLabel?: string;
  floorNames?: string[];
}> {
  const me = await requireStaff();
  const supabase = await createClient();

  const phone = normalisePhone(payload.phone);
  if (!payload.customer_name.trim() || phone.length !== 10) {
    return { ok: false, error: "Enter a valid customer name and 10-digit mobile number." };
  }
  if (!payload.hall_id || !payload.event_date || !payload.event_type) {
    return { ok: false, error: "Hall, event type, and event date are required." };
  }
  const todayYmd = new Date().toLocaleDateString("en-CA");
  if (payload.event_date < todayYmd) {
    return { ok: false, error: "Past dates cannot be booked. Please select today or a future date." };
  }
  if (!["morning", "evening", "both"].includes(payload.session)) {
    return { ok: false, error: "Please select Morning Session, Evening Session, or Both." };
  }

  let uniqueFloorIds = Array.from(new Set(payload.floor_ids.filter(Boolean)));
  if (uniqueFloorIds.length === 0) {
    return { ok: false, error: "Please add at least one floor before selecting rooms or saving." };
  }

  // Load centralized pricing & settings from Supabase (with resilient fallback if 0004 not yet run)
  const [allFloorsRes, settingsRes] = await Promise.all([
    supabase.from("floors").select("id, code, name, base_rate, sort_order").eq("is_active", true),
    supabase
      .from("app_settings")
      .select("setup_buffer_minutes, cleanup_buffer_minutes, ac_room_price, non_ac_room_price, two_room_event_types")
      .eq("id", true)
      .maybeSingle(),
  ]);

  const allFloors = allFloorsRes.data?.length
    ? allFloorsRes.data.map((f) => ({ ...f, base_rate: Number(f.base_rate) }))
    : DEFAULT_FLOORS;
  let hasMigration0004 = !allFloorsRes.error && Boolean(allFloorsRes.data?.length);

  // Enforce 1st & 2nd floor coupling on the backend
  uniqueFloorIds = expandCoupledFloorIds(uniqueFloorIds, allFloors);
  const floorRows = allFloors.filter((f) => uniqueFloorIds.includes(f.id) || uniqueFloorIds.includes(f.code));
  if (floorRows.length !== uniqueFloorIds.length) {
    return { ok: false, error: allFloorsRes.error?.message ?? "One or more selected floors are unavailable." };
  }

  let settings = settingsRes.data as {
    setup_buffer_minutes?: number | null;
    cleanup_buffer_minutes?: number | null;
    ac_room_price?: number | null;
    non_ac_room_price?: number | null;
    two_room_event_types?: string[] | null;
  } | null;

  if (settingsRes.error) {
    const baseSettings = await supabase
      .from("app_settings")
      .select("setup_buffer_minutes, cleanup_buffer_minutes")
      .eq("id", true)
      .maybeSingle();
    settings = baseSettings.data;
  }

  const sessionsToBook: ("morning" | "evening")[] =
    payload.session === "both" ? ["morning", "evening"] : [payload.session];

  if (hasMigration0004) {
    // Server-side per-floor, per-session availability check
    const { data: existingSlots, error: slotErr } = await supabase
      .from("booking_floors")
      .select("floor_id, session, floors(name)")
      .eq("event_date", payload.event_date)
      .eq("is_confirmed", true)
      .in("floor_id", uniqueFloorIds)
      .in("session", sessionsToBook);

    if (slotErr) {
      hasMigration0004 = false;
    } else if (existingSlots?.length) {
      const first = existingSlots[0];
      const fname = (first.floors as unknown as { name: string } | null)?.name ?? "Selected floor";
      return {
        ok: false,
        error: `${fname} is already booked for the ${first.session} session on ${payload.event_date}.`,
      };
    }
  }

  const acPrice = Number(settings?.ac_room_price ?? DEFAULT_ROOM_PRICING.ac_room_price);
  const nonAcPrice = Number(settings?.non_ac_room_price ?? DEFAULT_ROOM_PRICING.non_ac_room_price);
  const twoRoomEvents = settings?.two_room_event_types ?? DEFAULT_ROOM_PRICING.two_room_event_types;

  const allBooked = areAllFloorsBooked(uniqueFloorIds, allFloors);
  const complimentaryRooms = getComplimentaryRooms(payload.event_type, twoRoomEvents, allBooked);
  const acRooms = Math.max(0, Math.floor(Number(payload.ac_rooms) || 0));
  const nonAcRooms = Math.max(0, Math.floor(Number(payload.non_ac_rooms) || 0));
  const otherCharges = Math.max(0, Number(payload.other_charges) || 0);
  const discount = Number(payload.discount_amount) || 0;

  if (discount < 0) {
    return { ok: false, error: "Discount cannot be negative." };
  }
  if (discount > 0 && me.role !== "admin") {
    return { ok: false, error: "Only Admin can apply a booking discount." };
  }

  const totals = calculateBookingTotals({
    selectedFloors: floorRows.map((f) => ({ base_rate: Number(f.base_rate) })),
    session: payload.session,
    acRooms,
    nonAcRooms,
    acRoomPrice: acPrice,
    nonAcRoomPrice: nonAcPrice,
    otherCharges,
    discount,
  });

  if (discount > totals.subtotal) {
    return { ok: false, error: "Discount cannot exceed the booking subtotal." };
  }
  const advanceAmount = Math.max(0, Number(payload.advance_amount) || 0);
  if (advanceAmount > totals.finalAmount) {
    return { ok: false, error: "Advance received cannot exceed the final booking amount." };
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

  // 2. Create linked enquiry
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
      status: "converted",
      created_by: me.id,
    })
    .select("id")
    .single();
  if (ee || !enq) return { ok: false, error: ee?.message ?? "Failed to create enquiry." };

  const times = sessionToTimes(payload.session);
  const startAt = new Date(`${payload.event_date}T${times.start}`).toISOString();
  const endAt = new Date(`${payload.event_date}T${times.end}`).toISOString();
  const setup = settings?.setup_buffer_minutes ?? 60;
  const cleanup = settings?.cleanup_buffer_minutes ?? 60;
  const blockStart = new Date(new Date(startAt).getTime() - setup * 60_000).toISOString();
  const blockEnd = new Date(new Date(endAt).getTime() + cleanup * 60_000).toISOString();

  const notesText = [payload.requirements?.trim() || "", payload.notes?.trim() || ""].filter(Boolean).join("\n");

  // 3. Insert booking (with automatic fallback if 0004 columns aren't in DB yet)
  const baseBookingInsert = {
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
    total_amount: totals.finalAmount,
    status: "confirmed",
    notes: notesText || null,
    created_by: me.id,
    ...(payload.booking_date ? { created_at: new Date(`${payload.booking_date}T09:00:00`).toISOString() } : {}),
  };

  let booking: { id: string; booking_no: number } | null = null;
  let be: { message: string; code?: string } | null = null;

  if (hasMigration0004) {
    const res = await supabase
      .from("bookings")
      .insert({
        ...baseBookingInsert,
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
      })
      .select("id, booking_no")
      .single();
    booking = res.data;
    be = res.error;
    // If 0004 columns are missing from bookings table, retry with base columns
    if (be && (be.code === "PGRST204" || be.code === "42703" || be.message.includes("column"))) {
      hasMigration0004 = false;
    }
  }

  if (!hasMigration0004) {
    const allocTag = encodeAllocationMeta({
      session: payload.session,
      floorIds: floorRows.map((f) => f.id),
      floorNames: floorRows.map((f) => f.name),
      complimentaryRooms,
      acRooms,
      nonAcRooms,
    });
    const fallbackNotes = [notesText, allocTag].filter(Boolean).join("\n");
    const res = await supabase
      .from("bookings")
      .insert({
        ...baseBookingInsert,
        notes: fallbackNotes,
      })
      .select("id, booking_no")
      .single();
    booking = res.data;
    be = res.error;
  }

  if (be || !booking) {
    return {
      ok: false,
      error: be?.code === "23P01"
        ? "Booking conflict: this hall is already confirmed for that time slot."
        : (be?.message ?? "Failed to create booking."),
    };
  }

  // 4. Insert floor allocations when 0004 is active (DB unique index prevents race-condition double booking)
  if (hasMigration0004) {
    const floorAllocRows = sessionsToBook.flatMap((sess) =>
      floorRows.map((f) => ({
        booking_id: booking.id,
        floor_id: f.id,
        event_date: payload.event_date,
        session: sess,
        rate: Number(f.base_rate),
        is_confirmed: true,
      })),
    );

    const { error: bfe } = await supabase.from("booking_floors").insert(floorAllocRows);
    if (bfe) {
      await supabase.from("bookings").delete().eq("id", booking.id);
      return {
        ok: false,
        error:
          bfe.code === "23505"
            ? "One of the selected floors was just booked for this session. Please choose another floor or session."
            : bfe.message,
      };
    }
  }

  // 5. Associate selected existing vendors (no vendor amount/commission negotiation at booking time)
  const uniqueVendorIds = Array.from(new Set(payload.vendor_ids.filter(Boolean)));
  for (const vid of uniqueVendorIds) {
    const { data: v } = await supabase.from("vendors").select("category").eq("id", vid).maybeSingle();
    if (!v) continue;

    await supabase.from("vendor_referrals").insert({
      booking_id: booking.id,
      customer_id: customerId,
      vendor_id: vid,
      category: v.category,
      referred_by: me.id,
    });
    await supabase.from("vendor_assignments").upsert(
      {
        booking_id: booking.id,
        vendor_id: vid,
        requirements: `${v.category.replace("_", " ")} (${payload.session} session)`,
      },
      { onConflict: "booking_id,vendor_id" },
    );
    await supabase.from("vendor_agreements").upsert(
      {
        vendor_id: vid,
        booking_id: booking.id,
        customer_id: customerId,
        service_category: v.category,
      },
      { onConflict: "vendor_id,booking_id" },
    );
  }

  // 6. Record advance payment if > 0
  if (advanceAmount > 0) {
    const { error: pe } = await supabase.rpc("record_payment", {
      p_booking: booking.id,
      p_kind: "advance",
      p_amount: advanceAmount,
      p_mode: payload.payment_mode || "upi",
      p_txn_date: payload.advance_payment_date || new Date().toISOString().slice(0, 10),
      p_reference: payload.payment_reference?.trim() || null,
      p_notes: "Initial advance on booking confirmation",
    });
    if (pe) {
      return { ok: false, error: `Booking #${booking.booking_no} saved, but advance payment failed: ${pe.message}` };
    }
  }

  // 7. Automatically issue Customer Booking Confirmation Receipt (always, regardless of advance)
  const { data: brId } = await supabase.rpc("issue_booking_receipt", { p_booking: booking.id });
  let bookingReceiptNo: string | undefined;
  if (brId) {
    const { data: brRow } = await supabase
      .from("booking_receipts")
      .select("receipt_no")
      .eq("id", brId)
      .maybeSingle();
    bookingReceiptNo = brRow?.receipt_no;
  }

  // 8. Optional follow-up reminder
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
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/reports");
  revalidatePath("/admin/vendors");
  revalidatePath("/admin/expenses");
  revalidatePath("/admin/expenses/functions");
  revalidatePath("/admin", "layout");

  const sessionLabel =
    payload.session === "both"
      ? "Morning & Evening Sessions"
      : payload.session === "morning"
        ? "Morning Session"
        : "Evening Session";

  return {
    ok: true,
    bookingId: booking.id,
    bookingNo: booking.booking_no,
    bookingReceiptId: brId ?? undefined,
    bookingReceiptNo,
    status: "CONFIRMED",
    finalAmount: totals.finalAmount,
    sessionLabel,
    floorNames: floorRows.map((f) => f.name),
  };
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
