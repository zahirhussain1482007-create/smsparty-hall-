"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { enquirySchema, normalisePhone, statusSchema } from "@/lib/validation";

export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  duplicates?: { id: string; full_name: string; phone: string; email: string | null; enquiries: number }[];
  values?: Record<string, string>;
};

export async function createEnquiry(_: FormState | undefined, formData: FormData): Promise<FormState> {
  const raw = Object.fromEntries(formData.entries()) as Record<string, string>;
  const values = Object.fromEntries(Object.entries(raw).filter(([k]) => !k.startsWith("$")));
  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    parsed.error.issues.forEach((i) => (fieldErrors[String(i.path[0])] ??= i.message));
    return { fieldErrors, values };
  }
  const d = parsed.data;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "Session expired. Please sign in again.", values };

  const phone = normalisePhone(d.phone);
  // choice: "" (not decided) | "new" | <customer uuid>
  let customerId = raw.customer_choice || "";

  if (!customerId) {
    const { data: matches } = await supabase
      .from("customers")
      .select("id, full_name, phone, email, enquiries(count)")
      .eq("phone", phone)
      .is("deleted_at", null);
    if (matches?.length) {
      return {
        values,
        duplicates: matches.map((m) => ({
          id: m.id, full_name: m.full_name, phone: m.phone, email: m.email,
          enquiries: (m.enquiries as unknown as { count: number }[])?.[0]?.count ?? 0,
        })),
      };
    }
    customerId = "new";
  }

  if (customerId === "new") {
    const { data: c, error } = await supabase
      .from("customers")
      .insert({ full_name: d.full_name, phone, email: d.email ?? null, created_by: auth.user.id })
      .select("id")
      .single();
    if (error) return { error: "Could not save the customer. " + error.message, values };
    customerId = c.id;
  }

  const { data: enq, error } = await supabase
    .from("enquiries")
    .insert({
      customer_id: customerId,
      event_type: d.event_type,
      event_date: d.event_date ?? null,
      hall_id: d.hall_id ?? null,
      guest_count: d.guest_count ?? null,
      requirements: d.requirements ?? null,
      estimated_budget: d.estimated_budget ?? null,
      assigned_to: d.assigned_to ?? auth.user.id,
      source: d.source,
      created_by: auth.user.id,
    })
    .select("id")
    .single();
  if (error) return { error: "Could not save the enquiry. " + error.message, values };

  if (d.notes) {
    await supabase.from("enquiry_notes").insert({
      enquiry_id: enq.id, customer_id: customerId, author_id: auth.user.id, body: d.notes,
    });
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/enquiries/${enq.id}`);
}

export async function updateEnquiryStatus(enquiryId: string, customerId: string, status: string) {
  const parsed = statusSchema.safeParse(status);
  if (!parsed.success) return;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  const { error } = await supabase.from("enquiries").update({ status: parsed.data }).eq("id", enquiryId);
  if (error) return;
  await supabase.from("enquiry_notes").insert({
    enquiry_id: enquiryId, customer_id: customerId, author_id: auth.user.id,
    body: `Status changed to ${parsed.data.replace("_", " ")}`, kind: "status_change",
  });
  revalidatePath(`/admin/enquiries/${enquiryId}`);
  revalidatePath("/admin/enquiries");
}

export async function addEnquiryNote(enquiryId: string, customerId: string, formData: FormData) {
  const body = String(formData.get("body") ?? "").trim().slice(0, 4000);
  const followUp = String(formData.get("next_follow_up") ?? "");
  if (!body && !followUp) return;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  if (followUp) {
    await supabase.from("enquiries").update({ next_follow_up_at: new Date(followUp).toISOString() }).eq("id", enquiryId);
  }
  await supabase.from("enquiry_notes").insert({
    enquiry_id: enquiryId, customer_id: customerId, author_id: auth.user.id,
    body: body || `Next follow-up scheduled for ${followUp.replace("T", " ")}`,
    kind: followUp ? "follow_up" : "note",
  });
  revalidatePath(`/admin/enquiries/${enquiryId}`);
}
