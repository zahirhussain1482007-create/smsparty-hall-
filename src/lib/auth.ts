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

/** Cached per-request so layout + page share one auth/profile lookup. */
export const requireStaff = cache(async (): Promise<Profile> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, is_active")
    .eq("id", auth.user.id)
    .maybeSingle();
  if (!profile || !profile.is_active) redirect("/login?error=inactive");
  if (profile.role === "vendor") redirect("/vendor");
  return { ...(profile as Profile), email: auth.user.email };
});
