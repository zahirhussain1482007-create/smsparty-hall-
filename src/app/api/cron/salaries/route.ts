import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureRecurringSalaries } from "@/app/admin/expenses/actions";

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    await ensureRecurringSalaries();
    return NextResponse.json({ ok: true, source: "cron" });
  }

  // Otherwise require authenticated Admin
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await ensureRecurringSalaries();
  return NextResponse.json({ ok: true, source: "admin" });
}
