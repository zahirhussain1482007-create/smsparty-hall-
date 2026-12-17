"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";

export async function saveHall(formData: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const capacity = Number(formData.get("capacity")) || null;
  const description = String(formData.get("description") ?? "").trim() || null;
  if (!name) return;

  if (id) {
    await supabase.from("halls").update({ name, capacity, description }).eq("id", id);
  } else {
    await supabase.from("halls").insert({ name, capacity, description });
  }
  revalidatePath("/admin/settings");
  revalidatePath("/");
}

export async function toggleHall(id: string, isActive: boolean) {
  await requireStaff();
  const supabase = await createClient();
  await supabase.from("halls").update({ is_active: !isActive }).eq("id", id);
  revalidatePath("/admin/settings");
  revalidatePath("/");
}

export async function savePackage(formData: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const name = String(formData.get("name") ?? "").trim();
  const basePrice = formData.get("base_price") ? Number(formData.get("base_price")) : null;
  const description = String(formData.get("description") ?? "").trim() || null;
  if (!name) return;

  await supabase.from("packages").insert({ name, base_price: basePrice, description });
  revalidatePath("/admin/settings");
  revalidatePath("/");
}

export async function togglePackage(id: string, isActive: boolean) {
  await requireStaff();
  const supabase = await createClient();
  await supabase.from("packages").update({ is_active: !isActive }).eq("id", id);
  revalidatePath("/admin/settings");
  revalidatePath("/");
}

export async function updateAppSettings(formData: FormData) {
  const me = await requireStaff();
  if (me.role !== "admin") return;
  const supabase = await createClient();
  const hold_expiry_hours = Math.max(1, Number(formData.get("hold_expiry_hours")) || 48);
  const setup_buffer_minutes = Math.max(0, Number(formData.get("setup_buffer_minutes")) || 0);
  const cleanup_buffer_minutes = Math.max(0, Number(formData.get("cleanup_buffer_minutes")) || 0);
  const receipt_prefix = String(formData.get("receipt_prefix") ?? "SMS-RC").trim() || "SMS-RC";

  await supabase
    .from("app_settings")
    .update({ hold_expiry_hours, setup_buffer_minutes, cleanup_buffer_minutes, receipt_prefix })
    .eq("id", true);
  revalidatePath("/admin/settings");
}

export async function updateUserProfile(formData: FormData) {
  const me = await requireStaff();
  if (me.role !== "admin") return;
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const role = String(formData.get("role") ?? "employee");
  const is_active = formData.get("is_active") === "true";
  if (!id || !["admin", "employee", "vendor"].includes(role)) return;

  await supabase.from("profiles").update({ role, is_active }).eq("id", id);
  revalidatePath("/admin/settings");
}
