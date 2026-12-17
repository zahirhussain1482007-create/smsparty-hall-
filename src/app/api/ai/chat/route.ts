import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const MODEL = "gemini-2.5-flash";

const TOOLS = [
  {
    name: "search_customers",
    description: "Search customers by name or phone number.",
    parameters: {
      type: "OBJECT",
      properties: { query: { type: "STRING", description: "Name or phone digits" } },
      required: ["query"],
    },
  },
  {
    name: "get_enquiries",
    description: "Retrieve customer enquiries, optionally filtered by status or search query.",
    parameters: {
      type: "OBJECT",
      properties: {
        status: { type: "STRING" },
        query: { type: "STRING" },
      },
    },
  },
  {
    name: "get_tasks",
    description: "Retrieve employee tasks and reminders.",
    parameters: {
      type: "OBJECT",
      properties: {
        filter: { type: "STRING", description: "overdue | today | upcoming | all" },
      },
    },
  },
  {
    name: "get_bookings",
    description: "Retrieve bookings, optionally filtered by date range (YYYY-MM-DD) or status.",
    parameters: {
      type: "OBJECT",
      properties: {
        from_date: { type: "STRING" },
        to_date: { type: "STRING" },
        status: { type: "STRING" },
      },
    },
  },
  {
    name: "check_hall_availability",
    description: "Check which halls are available or booked/held on a specific date (YYYY-MM-DD).",
    parameters: {
      type: "OBJECT",
      properties: { date: { type: "STRING" } },
      required: ["date"],
    },
  },
  {
    name: "get_pending_balances",
    description: "List bookings with pending customer balances.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "get_vendor_commissions",
    description: "Retrieve vendor referrals, assignments, and pending/collected commissions.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "get_business_summary",
    description: "Get overall enquiry conversion, booking collections, and employee conversion counts.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "create_reminder",
    description: "Propose creating a follow-up task/reminder. Requires user confirmation before saving.",
    parameters: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING" },
        due_date: { type: "STRING", description: "YYYY-MM-DD" },
        priority: { type: "STRING", description: "low | medium | high | urgent" },
        customer_id: { type: "STRING" },
      },
      required: ["title", "due_date"],
    },
  },
  {
    name: "prepare_payment",
    description: "Propose recording a booking payment. Always requires user approval.",
    parameters: {
      type: "OBJECT",
      properties: {
        booking_id: { type: "STRING" },
        kind: { type: "STRING", description: "advance | subsequent | final" },
        amount: { type: "NUMBER" },
        mode: { type: "STRING", description: "cash | upi | card | bank_transfer | cheque" },
      },
      required: ["booking_id", "kind", "amount", "mode"],
    },
  },
];

const APPROVAL_TOOLS = new Set(["create_reminder", "prepare_payment"]);

async function runReadTool(
  supabase: Awaited<ReturnType<typeof createClient>>,
  name: string,
  args: Record<string, unknown>,
) {
  if (name === "search_customers") {
    const q = String(args.query ?? "").replace(/[%,()*\\]/g, " ").trim();
    const { data } = await supabase
      .from("customers")
      .select("id, full_name, phone, email")
      .is("deleted_at", null)
      .or(`full_name.ilike.%${q}%,phone.ilike.%${q}%`)
      .limit(10);
    return data ?? [];
  }
  if (name === "get_enquiries") {
    let q = supabase
      .from("enquiries")
      .select("id, event_type, event_date, status, next_follow_up_at, customers!inner(full_name, phone)")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(15);
    if (args.status) q = q.eq("status", String(args.status));
    if (args.query) {
      const s = String(args.query).replace(/[%,()*\\]/g, " ").trim();
      q = q.or(`full_name.ilike.%${s}%,phone.ilike.%${s}%`, { referencedTable: "customers" });
    }
    const { data } = await q;
    return data ?? [];
  }
  if (name === "get_tasks") {
    let q = supabase
      .from("tasks")
      .select("id, title, due_at, priority, status, customers(full_name)")
      .in("status", ["open", "in_progress"])
      .order("due_at", { ascending: true })
      .limit(20);
    const now = new Date().toISOString();
    if (args.filter === "overdue") q = q.lt("due_at", now);
    const { data } = await q;
    return data ?? [];
  }
  if (name === "get_bookings") {
    let q = supabase
      .from("bookings")
      .select("id, booking_no, event_category, start_at, end_at, status, total_amount, halls(name), customers(full_name)")
      .is("deleted_at", null)
      .order("start_at", { ascending: true })
      .limit(20);
    if (args.from_date) q = q.gte("start_at", `${args.from_date}T00:00:00`);
    if (args.to_date) q = q.lte("start_at", `${args.to_date}T23:59:59`);
    if (args.status) q = q.eq("status", String(args.status));
    const { data } = await q;
    return data ?? [];
  }
  if (name === "check_hall_availability") {
    const date = String(args.date ?? "");
    const [halls, bookings, holds] = await Promise.all([
      supabase.from("halls").select("id, name, capacity").eq("is_active", true).is("deleted_at", null),
      supabase
        .from("bookings")
        .select("hall_id, booking_no, status, start_at, end_at")
        .is("deleted_at", null)
        .neq("status", "cancelled")
        .gte("start_at", `${date}T00:00:00`)
        .lte("start_at", `${date}T23:59:59`),
      supabase
        .from("booking_holds")
        .select("hall_id, start_at, end_at")
        .is("released_at", null)
        .gt("expires_at", new Date().toISOString())
        .gte("start_at", `${date}T00:00:00`)
        .lte("start_at", `${date}T23:59:59`),
    ]);
    return { date, halls: halls.data ?? [], bookings: bookings.data ?? [], holds: holds.data ?? [] };
  }
  if (name === "get_pending_balances") {
    const { data } = await supabase
      .from("booking_balances")
      .select("booking_id, total_amount, net_received, pending_balance")
      .gt("pending_balance", 0);
    return data ?? [];
  }
  if (name === "get_vendor_commissions") {
    const [comms, pays, assigns] = await Promise.all([
      supabase.from("vendor_commissions").select("id, expected_amount, status, vendor_referrals(vendors(name), bookings(booking_no))"),
      supabase.from("vendor_commission_payments").select("commission_id, amount"),
      supabase.from("vendor_assignments").select("progress, vendors(name), bookings(booking_no, start_at)"),
    ]);
    return { commissions: comms.data ?? [], commission_payments: pays.data ?? [], assignments: assigns.data ?? [] };
  }
  if (name === "get_business_summary") {
    const [enq, pays, bookings] = await Promise.all([
      supabase.from("enquiries").select("status, assigned_to, profiles!enquiries_assigned_to_fkey(full_name)").is("deleted_at", null),
      supabase.from("payments").select("kind, amount"),
      supabase.from("bookings").select("status, total_amount").is("deleted_at", null),
    ]);
    return { enquiries: enq.data ?? [], payments: pays.data ?? [], bookings: bookings.data ?? [] };
  }
  return { error: "Unknown tool" };
}

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured in .env.local. Add your Gemini API key to enable the AI assistant." },
      { status: 503 },
    );
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active, full_name")
    .eq("id", auth.user.id)
    .maybeSingle();
  if (!profile?.is_active || !["admin", "employee"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const message = String(body?.message ?? "").trim();
  let conversationId = body?.conversationId as string | undefined;
  if (!message) return NextResponse.json({ error: "Message is required" }, { status: 400 });

  let history: { role: string; text: string }[] = [];
  if (conversationId) {
    const { data: conv } = await supabase
      .from("ai_conversations")
      .select("messages")
      .eq("id", conversationId)
      .maybeSingle();
    if (conv?.messages && Array.isArray(conv.messages)) {
      history = conv.messages as { role: string; text: string }[];
    }
  } else {
    const { data: created } = await supabase
      .from("ai_conversations")
      .insert({ user_id: auth.user.id, title: message.slice(0, 60), messages: [] })
      .select("id")
      .single();
    conversationId = created?.id;
  }

  const systemInstruction = `You are the SMS Party Hall Operations AI Assistant for staff (${profile.full_name}).
Today's date is ${new Date().toISOString().slice(0, 10)}.
Rules:
1. NEVER fabricate customers, bookings, payments, or numbers. Always call tools to retrieve real data.
2. Clearly distinguish retrieved facts, calculated totals, and missing data.
3. For creating reminders or recording payments, call the corresponding tool so the user gets an approval card.`;

  const contents = [
    ...history.slice(-10).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.text }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  const pendingActions: { logId: string; tool: string; input: Record<string, unknown> }[] = [];

  for (let step = 0; step < 4; step++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          tools: [{ functionDeclarations: TOOLS }],
        }),
      },
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json({ error: `Gemini API error: ${errText.slice(0, 200)}` }, { status: 502 });
    }

    const json = await res.json();
    const parts = json?.candidates?.[0]?.content?.parts ?? [];
    const calls = parts.filter((p: { functionCall?: unknown }) => p.functionCall);

    if (!calls.length) {
      const reply = parts.map((p: { text?: string }) => p.text ?? "").join("").trim() || "Done.";
      const nextHistory = [...history, { role: "user", text: message }, { role: "assistant", text: reply }];
      if (conversationId) {
        await supabase
          .from("ai_conversations")
          .update({ messages: nextHistory, updated_at: new Date().toISOString() })
          .eq("id", conversationId);
      }
      return NextResponse.json({ conversationId, reply, pendingActions });
    }

    contents.push({ role: "model", parts });
    const responseParts: unknown[] = [];

    for (const c of calls) {
      const { name, args = {} } = c.functionCall as { name: string; args: Record<string, unknown> };
      if (APPROVAL_TOOLS.has(name)) {
        const { data: log } = await supabase
          .from("ai_action_logs")
          .insert({
            conversation_id: conversationId ?? null,
            user_id: auth.user.id,
            tool: name,
            input: args,
            approval: "pending",
          })
          .select("id")
          .single();
        if (log) pendingActions.push({ logId: log.id, tool: name, input: args });
        responseParts.push({
          functionResponse: {
            name,
            response: { status: "awaiting_user_approval", message: "Presented confirmation card to user." },
          },
        });
      } else {
        const output = await runReadTool(supabase, name, args);
        await supabase.from("ai_action_logs").insert({
          conversation_id: conversationId ?? null,
          user_id: auth.user.id,
          tool: name,
          input: args,
          output: { count: Array.isArray(output) ? output.length : 1 },
          approval: "not_required",
        });
        responseParts.push({ functionResponse: { name, response: { result: output } } });
      }
    }

    contents.push({ role: "user", parts: responseParts as { text: string }[] });
  }

  return NextResponse.json({ conversationId, reply: "Could not complete the request within tool limits.", pendingActions });
}
