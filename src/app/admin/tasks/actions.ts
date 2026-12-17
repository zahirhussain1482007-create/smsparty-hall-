"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";

export async function createTask(formData: FormData) {
  const me = await requireStaff();
  const supabase = await createClient();

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const customer_id = String(formData.get("customer_id") ?? "") || null;
  const enquiry_id = String(formData.get("enquiry_id") ?? "") || null;
  const assigned_to = String(formData.get("assigned_to") ?? "") || me.id;
  const dueDate = String(formData.get("due_date") ?? "");
  const dueTime = String(formData.get("due_time") ?? "10:00");
  const priority = String(formData.get("priority") ?? "medium");
  const checklistRaw = String(formData.get("checklist") ?? "");

  if (!title || !dueDate) return;
  const due_at = new Date(`${dueDate}T${dueTime || "10:00"}`).toISOString();

  const { data: task, error } = await supabase
    .from("tasks")
    .insert({
      title,
      description,
      customer_id,
      enquiry_id,
      assigned_to,
      due_at,
      priority: ["low", "medium", "high", "urgent"].includes(priority) ? priority : "medium",
      created_by: me.id,
    })
    .select("id")
    .single();

  if (error || !task) return;

  const items = checklistRaw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (items.length) {
    await supabase.from("task_checklists").insert(
      items.map((label, position) => ({ task_id: task.id, label, position })),
    );
  }

  if (assigned_to !== me.id) {
    await supabase.from("notifications").insert({
      user_id: assigned_to,
      title: `New task assigned: ${title}`,
      body: description ?? undefined,
      link: "/admin/tasks",
    });
  }

  revalidatePath("/admin/tasks");
  revalidatePath("/admin");
}

export async function toggleChecklistItem(itemId: string, isDone: boolean) {
  const me = await requireStaff();
  const supabase = await createClient();
  await supabase
    .from("task_checklists")
    .update({
      is_done: !isDone,
      done_at: !isDone ? new Date().toISOString() : null,
      done_by: !isDone ? me.id : null,
    })
    .eq("id", itemId);
  revalidatePath("/admin/tasks");
}

export async function addChecklistItem(taskId: string, formData: FormData) {
  await requireStaff();
  const label = String(formData.get("label") ?? "").trim();
  if (!label) return;
  const supabase = await createClient();
  const { count } = await supabase
    .from("task_checklists")
    .select("id", { count: "exact", head: true })
    .eq("task_id", taskId);
  await supabase.from("task_checklists").insert({
    task_id: taskId,
    label,
    position: count ?? 0,
  });
  revalidatePath("/admin/tasks");
}

export async function completeTask(taskId: string, formData: FormData) {
  const me = await requireStaff();
  const supabase = await createClient();
  const notes = String(formData.get("completion_notes") ?? "").trim() || null;
  const nextFollowUp = String(formData.get("next_follow_up") ?? "");

  const { data: task } = await supabase
    .from("tasks")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      completion_notes: notes,
    })
    .eq("id", taskId)
    .select("title, customer_id, enquiry_id, assigned_to")
    .single();

  if (task?.enquiry_id && notes) {
    await supabase.from("enquiry_notes").insert({
      enquiry_id: task.enquiry_id,
      customer_id: task.customer_id,
      author_id: me.id,
      body: `Task "${task.title}" completed: ${notes}`,
      kind: "follow_up",
    });
  }

  if (nextFollowUp && task) {
    await supabase.from("tasks").insert({
      title: `Follow up: ${task.title.replace(/^Follow up:\s*/i, "")}`,
      customer_id: task.customer_id,
      enquiry_id: task.enquiry_id,
      assigned_to: task.assigned_to,
      due_at: new Date(nextFollowUp).toISOString(),
      priority: "medium",
      created_by: me.id,
    });
  }

  revalidatePath("/admin/tasks");
  revalidatePath("/admin");
}

export async function reopenTask(taskId: string) {
  await requireStaff();
  const supabase = await createClient();
  await supabase
    .from("tasks")
    .update({ status: "open", completed_at: null })
    .eq("id", taskId);
  revalidatePath("/admin/tasks");
}

export async function markNotificationRead(id: string) {
  await requireStaff();
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/admin", "layout");
}
