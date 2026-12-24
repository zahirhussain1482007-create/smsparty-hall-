"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";

export async function recordStaffPayment(formData: FormData) {
  await requireStaff();
  const supabase = await createClient();

  const booking_id = String(formData.get("booking_id") ?? "");
  const kind = String(formData.get("kind") ?? "subsequent");
  const amount = Number(formData.get("amount"));
  const mode = String(formData.get("mode") ?? "upi");
  const reference = String(formData.get("reference") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  const ref = (await headers()).get("referer") ?? "";
  const base = ref.includes("/admin/payments") ? "/admin/payments" : "/staff/payments";

  if (!booking_id || Number.isNaN(amount) || amount <= 0) {
    redirect(`${base}?err=Enter+a+valid+positive+amount`);
  }
  if (!["advance", "subsequent", "final"].includes(kind)) {
    redirect(`${base}?err=Invalid+payment+type`);
  }

  const { error } = await supabase.rpc("record_payment", {
    p_booking: booking_id,
    p_kind: kind,
    p_amount: amount,
    p_mode: mode,
    p_txn_date: new Date().toISOString().slice(0, 10),
    p_reference: reference,
    p_notes: notes,
  });

  if (error) {
    redirect(`${base}?booking=${booking_id}&err=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/staff/payments");
  revalidatePath("/staff");
  revalidatePath("/admin", "layout");
  redirect(`${base}?ok=1`);
}

export async function recordStaffPaymentJsonAction(payload: {
  booking_id: string;
  kind: "advance" | "subsequent" | "final";
  amount: number;
  mode: string;
  txn_date: string;
  reference?: string;
  notes?: string;
}): Promise<{ ok: boolean; error?: string; receiptId?: string; receiptNo?: string }> {
  await requireStaff();
  const supabase = await createClient();

  if (!payload.booking_id || Number.isNaN(payload.amount) || payload.amount <= 0) {
    return { ok: false, error: "Payment amount must be greater than zero." };
  }
  if (!["advance", "subsequent", "final"].includes(payload.kind)) {
    return { ok: false, error: "Invalid payment type." };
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

  revalidatePath("/staff/payments");
  revalidatePath("/staff");
  revalidatePath("/admin", "layout");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/reports");
  revalidatePath("/admin");

  return { ok: true, receiptId, receiptNo };
}
