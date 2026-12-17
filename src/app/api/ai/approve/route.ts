import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { logId, decision } = (await req.json().catch(() => ({}))) as {
    logId?: string;
    decision?: "approved" | "rejected";
  };
  if (!logId || !["approved", "rejected"].includes(decision ?? "")) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { data: log } = await supabase
    .from("ai_action_logs")
    .select("*")
    .eq("id", logId)
    .eq("user_id", auth.user.id)
    .eq("approval", "pending")
    .maybeSingle();
  if (!log) return NextResponse.json({ error: "Pending action not found" }, { status: 404 });

  if (decision === "rejected") {
    await supabase.from("ai_action_logs").update({ approval: "rejected" }).eq("id", logId);
    return NextResponse.json({ ok: true, status: "rejected" });
  }

  const input = (log.input ?? {}) as Record<string, unknown>;
  let output: Record<string, unknown> = {};

  if (log.tool === "create_reminder") {
    const { data, error } = await supabase
      .from("tasks")
      .insert({
        title: String(input.title ?? "Follow-up"),
        due_at: new Date(`${String(input.due_date)}T10:00:00`).toISOString(),
        priority: String(input.priority ?? "medium"),
        customer_id: input.customer_id ? String(input.customer_id) : null,
        assigned_to: auth.user.id,
        created_by: auth.user.id,
      })
      .select("id")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    output = { taskId: data.id };
  } else if (log.tool === "prepare_payment") {
    const { data, error } = await supabase.rpc("record_payment", {
      p_booking: String(input.booking_id),
      p_kind: String(input.kind ?? "advance"),
      p_amount: Number(input.amount),
      p_mode: String(input.mode ?? "upi"),
      p_txn_date: new Date().toISOString().slice(0, 10),
      p_reference: "AI-approved",
      p_notes: "Recorded via AI Assistant approval",
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    output = { paymentId: data };
  }

  await supabase.from("ai_action_logs").update({ approval: "approved", output }).eq("id", logId);
  return NextResponse.json({ ok: true, status: "approved", output });
}
