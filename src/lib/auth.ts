import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  full_name: string;
  role: "admin" | "employee" | "vendor";
  is_active: boolean;
  email?: string;
};

export const getSessionProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, is_active")
    .eq("id", auth.user.id)
    .maybeSingle();
  if (!profile) return null;
  return { ...(profile as Profile), email: auth.user.email };
});

/** Allows active admin or employee (used by Staff Portal & shared Staff Calendar booking). */
export const requireStaff = cache(async (): Promise<Profile> => {
  const profile = await getSessionProfile();
  if (!profile) redirect("/login");
  if (!profile.is_active) redirect("/login?error=inactive");
  if (profile.role === "vendor") redirect("/vendor");
  return profile;
});

/** Strictly requires active Admin role (used by all Admin pages & Server Actions). */
export const requireAdmin = cache(async (): Promise<Profile> => {
  const profile = await getSessionProfile();
  if (!profile) redirect("/login?next=/admin");
  if (!profile.is_active) redirect("/login?error=inactive");
  if (profile.role === "vendor") redirect("/vendor");
  if (profile.role !== "admin") redirect("/login?next=/admin&error=admin_only");
  return profile;
});

/** Non-redirecting Admin check for API route handlers. */
export async function requireAdminApi(): Promise<Profile | null> {
  const profile = await getSessionProfile();
  if (!profile || !profile.is_active || profile.role !== "admin") return null;
  return profile;
}
