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
