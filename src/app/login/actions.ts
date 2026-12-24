"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(_: { error?: string } | undefined, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Invalid email or password." };

  const next = String(formData.get("next") ?? "");
  if (next.startsWith("/admin") || next.startsWith("/vendor") || next.startsWith("/staff")) {
    redirect(next);
  }

  const { data: authData } = await supabase.auth.getUser();
  if (authData.user) {
    const { data: prof } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", authData.user.id)
      .maybeSingle();
    if (prof?.role === "vendor") redirect("/vendor");
    if (prof?.role === "employee") redirect("/staff");
  }
  redirect("/admin");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
