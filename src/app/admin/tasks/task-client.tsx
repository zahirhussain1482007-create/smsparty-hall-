"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CheckSquare, ChevronDown, ChevronUp, Clock, Plus, RotateCcw, Square } from "lucide-react";
import { clsx } from "clsx";
import { PRIORITY_STYLE, type TaskPriority } from "@/lib/constants";
import { btn, inputCls } from "@/components/ui";
import { addChecklistItem, completeTask, reopenTask, toggleChecklistItem } from "./actions";

export type TaskRow = {
  id: string;
  title: string;
  description: string | null;
  due_at: string;
  priority: TaskPriority;
  status: string;
  completed_at: string | null;
  completion_notes: string | null;
  customer_id: string | null;
  enquiry_id: string | null;
  customer_name: string | null;
  assignee_name: string | null;
  checklist: { id: string; label: string; is_done: boolean; done_at: string | null }[];
};

export function TaskCard({ task }: { task: TaskRow }) {
  const [open, setOpen] = useState(task.status !== "completed");
  const [nowMs] = useState(() => Date.now());
  const [pending, start] = useTransition();
  const overdue = task.status !== "completed" && new Date(task.due_at).getTime() < nowMs;
  const doneCount = task.checklist.filter((c) => c.is_done).length;

  return (
    <article className={clsx(
      "rounded-lg border bg-white p-4 transition-colors",
      overdue ? "border-danger/50" : "border-champagne/60",
    )}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={clsx("rounded-full px-2 py-0.5 text-[11px] font-medium capitalize", PRIORITY_STYLE[task.priority])}>
              {task.priority}
            </span>
            {overdue && (
              <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[11px] font-medium text-danger">Overdue</span>
            )}
            {task.checklist.length > 0 && (
              <span className="text-xs text-muted">{doneCount}/{task.checklist.length} done</span>
            )}
          </div>
          <h3 className="mt-1 font-sans text-base font-semibold text-plum">{task.title}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {new Date(task.due_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
            </span>
            {task.assignee_name && <span>Assigned: {task.assignee_name}</span>}
            {task.customer_id && task.customer_name && (
              <Link href={`/admin/customers/${task.customer_id}`} className="text-royal hover:underline">
                {task.customer_name}
              </Link>
            )}
            {task.enquiry_id && (
              <Link href={`/admin/enquiries/${task.enquiry_id}`} className="text-royal hover:underline">
                View enquiry
              </Link>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded p-1 text-muted hover:bg-ivory"
          aria-label={open ? "Collapse task" : "Expand task"}
        >
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>

      {open && (
        <div className="mt-4 space-y-4 border-t border-champagne/40 pt-3">
          {task.description && <p className="whitespace-pre-wrap text-sm text-plum/90">{task.description}</p>}

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Checklist</p>
            {task.checklist.length > 0 ? (
              <ul className="space-y-1.5">
                {task.checklist.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={pending || task.status === "completed"}
                      onClick={() => start(() => toggleChecklistItem(item.id, item.is_done))}
                      className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm hover:bg-ivory disabled:opacity-70"
                    >
                      {item.is_done ? (
                        <CheckSquare className="h-5 w-5 shrink-0 text-success" />
                      ) : (
                        <Square className="h-5 w-5 shrink-0 text-muted" />
                      )}
                      <span className={clsx(item.is_done && "text-muted line-through")}>{item.label}</span>
                      {item.done_at && (
                        <span className="ml-auto text-[11px] text-muted">
                          {new Date(item.done_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">No checklist items.</p>
            )}

            {task.status !== "completed" && (
              <form action={addChecklistItem.bind(null, task.id)} className="flex gap-2 pt-1">
                <input name="label" placeholder="Add checklist item…" required className={`${inputCls} py-1.5 text-xs`} />
                <button className={`${btn.secondary} py-1.5 text-xs`}>
                  <Plus className="h-3.5 w-3.5" />Add
                </button>
              </form>
            )}
          </div>

          {task.status === "completed" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-ivory p-3 text-xs">
              <div>
                <p className="font-medium text-success">
                  Completed {task.completed_at ? new Date(task.completed_at).toLocaleString("en-IN") : ""}
                </p>
                {task.completion_notes && <p className="mt-1 text-plum">{task.completion_notes}</p>}
              </div>
              <form action={reopenTask.bind(null, task.id)}>
                <button className={`${btn.secondary} py-1 text-xs`}>
                  <RotateCcw className="h-3.5 w-3.5" />Reopen
                </button>
              </form>
            </div>
          ) : (
            <form action={completeTask.bind(null, task.id)} className="space-y-2 rounded-md bg-ivory p-3">
              <textarea
                name="completion_notes"
                rows={2}
                placeholder="Follow-up notes / customer response…"
                className={`${inputCls} text-xs`}
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs text-muted">Schedule next follow-up:</label>
                <input type="datetime-local" name="next_follow_up" className={`${inputCls} w-auto py-1 text-xs`} />
                <button className={`${btn.primary} ml-auto py-1.5 text-xs`}>Mark task complete</button>
              </div>
            </form>
          )}
        </div>
      )}
    </article>
  );
}
