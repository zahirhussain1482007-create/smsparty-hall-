import Link from "next/link";
import { clsx } from "clsx";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader, btn, inputCls } from "@/components/ui";
import { TASK_PRIORITIES, type TaskPriority } from "@/lib/constants";
import { createTask } from "./actions";
import { TaskCard, type TaskRow } from "./task-client";

const FILTERS = [
  ["my", "My Tasks"],
  ["today", "Due Today"],
  ["upcoming", "Upcoming"],
  ["overdue", "Overdue"],
  ["completed", "Completed"],
  ["all", "All Open"],
] as const;

export default async function TasksPage({ searchParams }: {
  searchParams: Promise<{ view?: string; enquiry?: string; customer?: string }>;
}) {
  const me = await requireStaff();
  const sp = await searchParams;
  const view = FILTERS.find(([k]) => k === sp.view)?.[0] ?? "my";
  const supabase = await createClient();

  const [tasksRes, customersRes, enquiriesRes, staffRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("*, customers(full_name), assignee:profiles!tasks_assigned_to_fkey(full_name), task_checklists(id, label, is_done, done_at, position)")
      .order("due_at", { ascending: true }),
    supabase.from("customers").select("id, full_name, phone").is("deleted_at", null).order("full_name").limit(100),
    supabase.from("enquiries").select("id, event_type, customers(full_name)").is("deleted_at", null).order("created_at", { ascending: false }).limit(100),
    supabase.from("profiles").select("id, full_name").eq("is_active", true).in("role", ["admin", "employee"]).order("full_name"),
  ]);

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const endOfDay = startOfDay + 86_400_000;

  const allTasks: TaskRow[] = (tasksRes.data ?? []).map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    due_at: t.due_at,
    priority: t.priority as TaskPriority,
    status: t.status,
    completed_at: t.completed_at,
    completion_notes: t.completion_notes,
    customer_id: t.customer_id,
    enquiry_id: t.enquiry_id,
    customer_name: (t.customers as unknown as { full_name: string } | null)?.full_name ?? null,
    assignee_name: (t.assignee as unknown as { full_name: string } | null)?.full_name ?? null,
    checklist: ((t.task_checklists ?? []) as { id: string; label: string; is_done: boolean; done_at: string | null; position: number }[])
      .sort((a, b) => a.position - b.position),
  }));

  const rawList = tasksRes.data ?? [];
  const filtered = allTasks.filter((t, idx) => {
    const row = rawList[idx];
    const due = new Date(t.due_at).getTime();
    if (view === "completed") return t.status === "completed";
    if (t.status === "completed" || t.status === "cancelled") return false;
    if (view === "my") return row.assigned_to === me.id;
    if (view === "today") return due >= startOfDay && due < endOfDay;
    if (view === "upcoming") return due >= endOfDay;
    if (view === "overdue") return due < now.getTime();
    return true;
  });

  const overdueCount = allTasks.filter((t) => t.status !== "completed" && new Date(t.due_at).getTime() < now.getTime()).length;

  return (
    <>
      <PageHeader
        title="Tasks & Reminders"
        subtitle={`${overdueCount} overdue · Task completion never automatically confirms a booking.`}
      />

      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-champagne/60">
        {FILTERS.map(([k, label]) => (
          <Link
            key={k}
            href={`/admin/tasks?view=${k}`}
            className={clsx(
              "whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium",
              view === k ? "border-gold text-plum" : "border-transparent text-muted hover:text-plum",
            )}
          >
            {label}
            {k === "overdue" && overdueCount > 0 && (
              <span className="ml-1.5 rounded-full bg-danger/15 px-1.5 py-0.5 text-[11px] text-danger">{overdueCount}</span>
            )}
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {filtered.length ? (
            filtered.map((t) => <TaskCard key={t.id} task={t} />)
          ) : (
            <Card>
              <EmptyState title="No tasks in this view" hint="Create a follow-up task or switch tabs to see other tasks." />
            </Card>
          )}
        </div>

        <Card title="Create Reminder / Task">
          <form action={createTask} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Task title *</label>
              <input name="title" placeholder="e.g. Follow up with Ajay" required className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Customer</label>
              <select name="customer_id" defaultValue={sp.customer ?? ""} className={inputCls}>
                <option value="">None</option>
                {(customersRes.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.full_name} ({c.phone})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Related enquiry</label>
              <select name="enquiry_id" defaultValue={sp.enquiry ?? ""} className={inputCls}>
                <option value="">None</option>
                {(enquiriesRes.data ?? []).map((e) => {
                  const cname = (e.customers as unknown as { full_name: string } | null)?.full_name ?? "";
                  return <option key={e.id} value={e.id}>{cname} — {e.event_type}</option>;
                })}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Due date *</label>
                <input name="due_date" type="date" required defaultValue={now.toISOString().slice(0, 10)} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Due time</label>
                <input name="due_time" type="time" defaultValue="10:00" className={inputCls} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Assigned to</label>
                <select name="assigned_to" defaultValue={me.id} className={inputCls}>
                  {(staffRes.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>{s.full_name || "Unnamed"}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Priority</label>
                <select name="priority" defaultValue="medium" className={inputCls}>
                  {TASK_PRIORITIES.map((p) => <option key={p} value={p} className="capitalize">{p}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Description</label>
              <textarea name="description" rows={2} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Checklist (one item per line)</label>
              <textarea
                name="checklist"
                rows={4}
                placeholder={"Call customer\nDiscuss event package\nRecord next action"}
                className={inputCls}
              />
            </div>
            <button className={`${btn.primary} w-full`}>Create Reminder</button>
          </form>
        </Card>
      </div>
    </>
  );
}
