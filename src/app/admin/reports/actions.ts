"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";

export async function recordExpense(formData: FormData) {
  const me = await requireStaff();
  if (me.role !== "admin") return;
  const supabase = await createClient();

  const category = String(formData.get("category") ?? "").trim();
  const amount = Number(formData.get("amount"));
  const spent_on = String(formData.get("spent_on") ?? "") || new Date().toISOString().slice(0, 10);
  const booking_id = String(formData.get("booking_id") ?? "") || null;
  const description = String(formData.get("description") ?? "").trim() || null;

  if (!category || Number.isNaN(amount) || amount <= 0) return;

  await supabase.from("expenses").insert({
    category,
    amount,
    spent_on,
    booking_id,
    description,
    recorded_by: me.id,
  });

  revalidatePath("/admin/reports");
}
