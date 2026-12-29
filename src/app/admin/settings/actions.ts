"use server";

import { revalidatePath } from "next/cache";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";

export async function saveHall(formData: FormData) {
  await requireAdmin();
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
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("halls").update({ is_active: !isActive }).eq("id", id);
  revalidatePath("/admin/settings");
  revalidatePath("/");
}

export async function savePackage(formData: FormData) {
  await requireAdmin();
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
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("packages").update({ is_active: !isActive }).eq("id", id);
  revalidatePath("/admin/settings");
  revalidatePath("/");
}

export async function updateAppSettings(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const hold_expiry_hours = Math.max(1, Number(formData.get("hold_expiry_hours")) || 48);
  const setup_buffer_minutes = Math.max(0, Number(formData.get("setup_buffer_minutes")) || 0);
  const cleanup_buffer_minutes = Math.max(0, Number(formData.get("cleanup_buffer_minutes")) || 0);
  const receipt_prefix = String(formData.get("receipt_prefix") ?? "SMS-RC").trim() || "SMS-RC";
  const ac_room_price = Math.max(0, Number(formData.get("ac_room_price")) || 1500);
  const non_ac_room_price = Math.max(0, Number(formData.get("non_ac_room_price")) || 1000);

  await supabase
    .from("app_settings")
    .update({ hold_expiry_hours, setup_buffer_minutes, cleanup_buffer_minutes, receipt_prefix, ac_room_price, non_ac_room_price })
    .eq("id", true);
  revalidatePath("/admin/settings");
  revalidatePath("/admin/calendar");
}

export async function updateFloorRate(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const base_rate = Math.max(0, Number(formData.get("base_rate")) || 0);
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("floors").update({ base_rate }).eq("id", id);
  revalidatePath("/admin/settings");
  revalidatePath("/admin/calendar");
  revalidatePath("/staff");
}

export async function updateUserProfile(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const role = String(formData.get("role") ?? "employee");
  const is_active = formData.get("is_active") === "true";
  if (!id || !["admin", "employee", "vendor"].includes(role)) return;

  await supabase.from("profiles").update({ role, is_active }).eq("id", id);
  revalidatePath("/admin/settings");
}

export async function createUserAccount(formData: FormData) {
  await requireAdmin();
  const full_name = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "employee");

  if (!full_name || !email || password.length < 6 || !["admin", "employee", "vendor"].includes(role)) {
    return;
  }

  const adminDb = createServiceClient();
  const { data: created, error } = await adminDb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name },
  });
  if (error || !created.user) return;

  await adminDb
    .from("profiles")
    .update({ full_name, role, is_active: true })
    .eq("id", created.user.id);

  revalidatePath("/admin/settings");
}

export async function removeUserAccount(id: string) {
  const me = await requireAdmin();
  if (!id || id === me.id) return;

  const adminDb = createServiceClient();
  const { error } = await adminDb.auth.admin.deleteUser(id);
  if (error) {
    // Preserve audit/financial integrity if user is referenced by bookings/payments: deactivate instead.
    await adminDb.from("profiles").update({ is_active: false }).eq("id", id);
  }
  revalidatePath("/admin/settings");
}
