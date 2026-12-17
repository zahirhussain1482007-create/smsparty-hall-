"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";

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
