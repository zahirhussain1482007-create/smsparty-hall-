import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/server";
import { normalisePhone } from "@/lib/validation";

// Best-effort per-instance rate limit. For production add an edge/WAF or Upstash limiter.
const hits = new Map<string, number[]>();
const LIMIT = 5, WINDOW = 10 * 60_000;

const schema = z.object({
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().refine((v) => normalisePhone(v).length === 10, "Invalid phone"),
  email: z.string().trim().email().max(200).optional().or(z.literal("")),
  event_type: z.string().trim().min(2).max(60),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  guest_count: z.coerce.number().int().positive().max(100000).optional().or(z.literal("")),
  message: z.string().trim().max(2000).optional(),
  website: z.string().optional(), // honeypot – must stay empty
});

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW);
  if (recent.length >= LIMIT) {
    return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });
  }
  hits.set(ip, [...recent, now]);

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Please check the form and try again." }, { status: 400 });
  const d = parsed.data;
  if (d.website) return NextResponse.json({ ok: true }); // bot: pretend success, store nothing

  try {
    const db = createServiceClient();
    const phone = normalisePhone(d.phone);
    const { data: existing } = await db.from("customers").select("id, full_name").eq("phone", phone).is("deleted_at", null);

    // Employee-controlled matching: never auto-merge public submissions into an existing profile.
    const { data: cust, error: ce } = await db
      .from("customers")
      .insert({ full_name: d.full_name, phone, email: d.email || null })
      .select("id").single();
    if (ce) throw ce;

    const { data: enq, error: ee } = await db
      .from("enquiries")
      .insert({
        customer_id: cust.id, event_type: d.event_type, event_date: d.event_date || null,
        guest_count: d.guest_count === "" ? null : d.guest_count ?? null,
        requirements: d.message || null, source: "website",
      })
      .select("id").single();
    if (ee) throw ee;

    if (existing?.length) {
      await db.from("enquiry_notes").insert({
        enquiry_id: enq.id, customer_id: cust.id, kind: "note",
        body: `Possible duplicate: ${existing.length} existing customer record(s) share this phone number (${existing.map((e) => e.full_name).join(", ")}). Review and match manually.`,
      });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "We could not save your enquiry. Please call us instead." }, { status: 500 });
  }
}
