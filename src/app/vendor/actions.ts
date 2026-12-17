"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function updateVendorProgress(formData: FormData) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;

  const id = String(formData.get("id") ?? "");
  const progress = String(formData.get("progress") ?? "assigned");
  const progress_note = String(formData.get("progress_note") ?? "").trim() || null;
  if (!id || !["assigned", "accepted", "in_progress", "completed"].includes(progress)) return;

  await supabase.from("vendor_assignments").update({ progress, progress_note }).eq("id", id);
  revalidatePath("/vendor");
}
