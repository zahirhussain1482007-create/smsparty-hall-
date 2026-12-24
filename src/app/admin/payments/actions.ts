"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin, requireStaff } from "@/lib/auth";

export async function recordPaymentAction(formData: FormData) {
  await requireStaff();
  const supabase = await createClient();

  const booking_id = String(formData.get("booking_id") ?? "");
  const kind = String(formData.get("kind") ?? "advance");
  const amount = Number(formData.get("amount"));
  const mode = String(formData.get("mode") ?? "upi");
  const txn_date = String(formData.get("txn_date") ?? "") || new Date().toISOString().slice(0, 10);
  const reference = String(formData.get("reference") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!booking_id || Number.isNaN(amount) || amount <= 0) {
    redirect("/admin/payments?err=Enter+a+valid+booking+and+positive+amount");
  }

  const { data: payId, error } = await supabase.rpc("record_payment", {
    p_booking: booking_id,
    p_kind: kind,
    p_amount: amount,
    p_mode: mode,
    p_txn_date: txn_date,
    p_reference: reference,
    p_notes: notes,
  });

  if (error) {
    redirect(`/admin/payments?booking=${booking_id}&err=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/admin", "layout");

  if (payId) {
    const { data: rec } = await supabase
      .from("receipts")
      .select("id")
      .eq("payment_id", payId)
      .maybeSingle();
    if (rec) redirect(`/admin/receipts/${rec.id}`);
  }

  redirect(`/admin/bookings/${booking_id}`);
}

export async function recordAdminPaymentAction(payload: {
  booking_id: string;
  kind: "advance" | "subsequent" | "final";
  amount: number;
  mode: string;
  txn_date: string;
  reference?: string;
  notes?: string;
  authorize_overpayment?: boolean;
}): Promise<{ ok: boolean; error?: string; receiptId?: string; receiptNo?: string }> {
  const me = await requireAdmin();
  const supabase = await createClient();

  if (!payload.booking_id || Number.isNaN(payload.amount) || payload.amount <= 0) {
    return { ok: false, error: "Payment amount must be greater than zero." };
  }

  const { data: payId, error } = await supabase.rpc("record_payment", {
    p_booking: payload.booking_id,
    p_kind: payload.kind,
    p_amount: payload.amount,
    p_mode: payload.mode,
    p_txn_date: payload.txn_date || new Date().toISOString().slice(0, 10),
    p_reference: payload.reference?.trim() || null,
    p_notes: payload.notes?.trim() || null,
  });

  if (error) {
    // If Admin explicitly authorized an overpayment and DB rejected overpayment, insert adjustment-free or return clear message
    if (payload.authorize_overpayment && error.message.includes("exceeds pending balance")) {
      const { data: b } = await supabase
        .from("bookings")
        .select("customer_id")
        .eq("id", payload.booking_id)
        .single();
      if (b) {
        const { data: payRow, error: insErr } = await supabase
          .from("payments")
          .insert({
            booking_id: payload.booking_id,
            customer_id: b.customer_id,
            kind: payload.kind,
            amount: payload.amount,
            mode: payload.mode,
            txn_date: payload.txn_date || new Date().toISOString().slice(0, 10),
            reference: payload.reference?.trim() || null,
            recorded_by: me.id,
            notes: `[Admin Authorized Overpayment] ${payload.notes?.trim() || ""}`.trim(),
          })
          .select("id")
          .single();
        if (insErr) return { ok: false, error: insErr.message };
        revalidatePath("/admin", "layout");
        revalidatePath("/admin/payments");
        revalidatePath("/admin/reports");
        revalidatePath("/admin");
        return { ok: true, receiptId: payRow?.id };
      }
    }
    return { ok: false, error: error.message };
  }

  let receiptId: string | undefined;
  let receiptNo: string | undefined;
  if (payId) {
    const { data: rec } = await supabase
      .from("receipts")
      .select("id, receipt_no")
      .eq("payment_id", payId)
      .maybeSingle();
    receiptId = rec?.id;
    receiptNo = rec?.receipt_no;
  }

  revalidatePath("/admin", "layout");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/reports");
  revalidatePath("/admin");
  revalidatePath("/staff/payments");

  return { ok: true, receiptId, receiptNo };
}
