"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(_: { error?: string } | undefined, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const expectedRole = String(formData.get("expected_role") ?? "admin");

  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { data: authData, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !authData.user) return { error: "Invalid email or password." };

  const { data: prof } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (!prof || !prof.is_active) {
    await supabase.auth.signOut();
    return { error: "Your account is inactive. Ask an administrator to activate it." };
  }

  if (expectedRole === "admin" && prof.role !== "admin") {
    await supabase.auth.signOut();
    return { error: "Access denied: this account is not an Admin. Use Staff Login instead." };
  }
  if (expectedRole === "employee" && prof.role !== "employee") {
    await supabase.auth.signOut();
    return {
      error:
        prof.role === "admin"
          ? "This is an Admin account. Switch to Admin Login."
          : "Access denied: this account is not a Staff account.",
    };
  }

  const next = String(formData.get("next") ?? "");
  if (prof.role === "vendor") redirect("/vendor");
  if (prof.role === "employee") {
    redirect(next.startsWith("/staff") ? next : "/staff");
  }
  redirect(next.startsWith("/admin") ? next : "/admin");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
