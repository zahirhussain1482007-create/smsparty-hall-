"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";

export async function createStaffReminder(formData: FormData) {
  const me = await requireStaff();
  const supabase = await createClient();

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const customer_id = String(formData.get("customer_id") ?? "") || null;
  const enquiry_id = String(formData.get("enquiry_id") ?? "") || null;
  const assigned_to = String(formData.get("assigned_to") ?? "") || me.id;
  const dueDate = String(formData.get("due_date") ?? "");
  const dueTime = String(formData.get("due_time") ?? "10:00");

  if (!title || !dueDate) return;

  await supabase.from("tasks").insert({
    title,
    description,
    customer_id,
    enquiry_id,
    assigned_to,
    due_at: new Date(`${dueDate}T${dueTime || "10:00"}`).toISOString(),
    priority: "medium",
    created_by: me.id,
  });

  revalidatePath("/staff/reminders");
  revalidatePath("/staff");
  revalidatePath("/admin/tasks");
}

export async function rescheduleReminder(formData: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const dueDate = String(formData.get("due_date") ?? "");
  const dueTime = String(formData.get("due_time") ?? "10:00");
  const note = String(formData.get("note") ?? "").trim();
  if (!id || !dueDate) return;

  const updatePayload: Record<string, string> = {
    due_at: new Date(`${dueDate}T${dueTime || "10:00"}`).toISOString(),
  };
  if (note) updatePayload.description = note;

  await supabase.from("tasks").update(updatePayload).eq("id", id);
  revalidatePath("/staff/reminders");
  revalidatePath("/admin/tasks");
}

export async function completeStaffReminder(formData: FormData) {
  const me = await requireStaff();
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const completion_notes = String(formData.get("completion_notes") ?? "").trim() || null;
  if (!id) return;

  const { data: task } = await supabase
    .from("tasks")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      completion_notes,
    })
    .eq("id", id)
    .select("title, customer_id, enquiry_id")
    .single();

  if (task?.enquiry_id && completion_notes) {
    await supabase.from("enquiry_notes").insert({
      enquiry_id: task.enquiry_id,
      customer_id: task.customer_id,
      author_id: me.id,
      body: `Reminder "${task.title}" completed: ${completion_notes}`,
      kind: "follow_up",
    });
  }

  revalidatePath("/staff/reminders");
  revalidatePath("/staff");
  revalidatePath("/admin/tasks");
}
