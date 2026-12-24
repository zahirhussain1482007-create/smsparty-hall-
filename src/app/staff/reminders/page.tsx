import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader, btn, fmtDate, inputCls, inr } from "@/components/ui";
import { completeStaffReminder, createStaffReminder, rescheduleReminder } from "./actions";

export default async function StaffRemindersPage() {
  const me = await requireStaff();
  const supabase = await createClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const endOfDay = startOfDay + 86_400_000;
  const nextWeekIso = new Date(now.getTime() + 7 * 86_400_000).toISOString();

  const [tasksRes, customersRes, enquiriesRes, staffRes, upcomingBookingsRes, provisionalRes, balancesRes] =
    await Promise.all([
      supabase
        .from("tasks")
        .select("*, customers(full_name, phone), assignee:profiles!tasks_assigned_to_fkey(full_name)")
        .order("due_at", { ascending: true }),
      supabase.from("customers").select("id, full_name, phone").is("deleted_at", null).order("full_name").limit(100),
      supabase
        .from("enquiries")
        .select("id, event_type, customers(full_name)")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase.from("profiles").select("id, full_name").eq("is_active", true).in("role", ["admin", "employee"]).order("full_name"),
      supabase
        .from("bookings")
        .select("id, booking_no, event_category, start_at, customers(full_name), halls(name)")
        .is("deleted_at", null)
        .eq("status", "confirmed")
        .gte("start_at", nowIso)
        .lte("start_at", nextWeekIso)
        .order("start_at"),
      supabase
        .from("bookings")
        .select("id, booking_no, event_category, start_at, customers(full_name)")
        .is("deleted_at", null)
        .eq("status", "provisional")
        .gte("start_at", nowIso)
        .order("start_at")
        .limit(5),
      supabase.from("booking_balances").select("booking_id, pending_balance").gt("pending_balance", 0),
    ]);

  const tasks = tasksRes.data ?? [];
  const openTasks = tasks.filter((t) => t.status === "open" || t.status === "in_progress");
  const overdue = openTasks.filter((t) => new Date(t.due_at).getTime() < now.getTime());
  const today = openTasks.filter((t) => {
    const ms = new Date(t.due_at).getTime();
    return ms >= startOfDay && ms < endOfDay;
  });
  const upcoming = openTasks.filter((t) => new Date(t.due_at).getTime() >= endOfDay);
  const completed = tasks.filter((t) => t.status === "completed").slice(0, 10);

  const pendingBalCount = balancesRes.data?.length ?? 0;
  const totalPendingAmt = (balancesRes.data ?? []).reduce((s, b) => s + Number(b.pending_balance), 0);

  return (
    <>
      <PageHeader
        title="Reminders & Follow-ups"
        subtitle="Track customer follow-ups, confirmations, upcoming events, and payment deadlines."
      />

      {/* Automatic Highlights */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-lg border border-danger/40 bg-white p-4">
          <p className="text-xs font-medium uppercase text-danger">Overdue Reminders</p>
          <p className="money mt-1 text-2xl text-danger">{overdue.length}</p>
        </div>
        <div className="rounded-lg border border-gold bg-white p-4">
          <p className="text-xs font-medium uppercase text-plum">Today&rsquo;s Reminders</p>
          <p className="money mt-1 text-2xl text-plum">{today.length}</p>
        </div>
        <div className="rounded-lg border border-champagne bg-white p-4">
          <p className="text-xs font-medium uppercase text-muted">Upcoming Events (7d)</p>
          <p className="money mt-1 text-2xl text-royal">{upcomingBookingsRes.data?.length ?? 0}</p>
        </div>
        <div className="rounded-lg border border-champagne bg-white p-4">
          <p className="text-xs font-medium uppercase text-muted">Pending Confirmations</p>
          <p className="money mt-1 text-2xl text-plum">{provisionalRes.data?.length ?? 0}</p>
        </div>
        <div className="rounded-lg border border-champagne bg-white p-4">
          <p className="text-xs font-medium uppercase text-muted">Payment Deadlines</p>
          <p className="money mt-1 text-lg text-royal">{pendingBalCount} ({inr(totalPendingAmt)})</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Active Reminders">
            {!openTasks.length ? (
              <EmptyState title="No active reminders" hint="Create a follow-up reminder using the form on the right." />
            ) : (
              <div className="space-y-3">
                {openTasks.map((t) => {
                  const isOverdue = new Date(t.due_at).getTime() < now.getTime();
                  const isToday = new Date(t.due_at).getTime() >= startOfDay && new Date(t.due_at).getTime() < endOfDay;
                  const cust = t.customers as unknown as { full_name: string; phone: string } | null;
                  const assignee = t.assignee as unknown as { full_name: string } | null;
                  const dStr = t.due_at.slice(0, 10);
                  const tStr = new Date(t.due_at).toTimeString().slice(0, 5);

                  return (
                    <article
                      key={t.id}
                      className={`rounded-lg border p-4 ${isOverdue ? "border-danger/50 bg-danger/5" : isToday ? "border-gold bg-gold/10" : "border-champagne/60 bg-ivory/40"}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            {isOverdue && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[10px] font-semibold text-danger">OVERDUE</span>}
                            {!isOverdue && isToday && <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-semibold text-plum">TODAY</span>}
                            <span className="text-xs text-muted">
                              {new Date(t.due_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </div>
                          <h3 className="mt-1 font-sans text-sm font-semibold text-plum">{t.title}</h3>
                          <p className="text-xs text-muted">
                            {cust ? `${cust.full_name} (${cust.phone}) · ` : ""}
                            Assigned: {assignee?.full_name || "Staff"}
                          </p>
                          {t.description && <p className="mt-1 text-xs text-plum/80">{t.description}</p>}
                        </div>
                      </div>

                      <div className="mt-3 grid gap-2 border-t border-champagne/40 pt-3 sm:grid-cols-2">
                        {/* Reschedule / Edit */}
                        <form action={rescheduleReminder} className="flex flex-wrap items-center gap-1.5">
                          <input type="hidden" name="id" value={t.id} />
                          <input name="due_date" type="date" defaultValue={dStr} className={`${inputCls} w-auto py-1 text-xs`} />
                          <input name="due_time" type="time" defaultValue={tStr} className={`${inputCls} w-auto py-1 text-xs`} />
                          <button className={`${btn.secondary} py-1 text-xs`}>Reschedule</button>
                        </form>

                        {/* Complete with follow-up note */}
                        <form action={completeStaffReminder} className="flex gap-1.5">
                          <input type="hidden" name="id" value={t.id} />
                          <input name="completion_notes" placeholder="Follow-up note…" className={`${inputCls} py-1 text-xs`} />
                          <button className={`${btn.primary} shrink-0 py-1 text-xs`}>Complete</button>
                        </form>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </Card>

          {upcoming.length === 0 && completed.length > 0 && (
            <Card title="Recently Completed">
              <ul className="divide-y divide-champagne/40 text-xs">
                {completed.map((t) => (
                  <li key={t.id} className="py-2">
                    <span className="font-medium line-through text-muted">{t.title}</span>
                    {t.completion_notes && <span className="ml-2 text-plum">— {t.completion_notes}</span>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Create Reminder">
            <form action={createStaffReminder} className="space-y-3">
              <input name="title" placeholder="Reminder title *" required className={inputCls} />
              <select name="customer_id" className={inputCls}>
                <option value="">Select customer (optional)</option>
                {(customersRes.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.full_name} ({c.phone})</option>
                ))}
              </select>
              <select name="enquiry_id" className={inputCls}>
                <option value="">Related enquiry (optional)</option>
                {(enquiriesRes.data ?? []).map((e) => {
                  const cname = (e.customers as unknown as { full_name: string } | null)?.full_name ?? "";
                  return <option key={e.id} value={e.id}>{cname} — {e.event_type}</option>;
                })}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input name="due_date" type="date" required defaultValue={now.toISOString().slice(0, 10)} className={inputCls} />
                <input name="due_time" type="time" defaultValue="10:00" className={inputCls} />
              </div>
              <select name="assigned_to" defaultValue={me.id} className={inputCls}>
                {(staffRes.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>{s.full_name || "Staff"}</option>
                ))}
              </select>
              <textarea name="description" rows={2} placeholder="Reminder description / notes" className={inputCls} />
              <button className={`${btn.primary} w-full`}>Save Reminder</button>
            </form>
          </Card>

          <Card title="Upcoming Events & Confirmations">
            {upcomingBookingsRes.data?.length || provisionalRes.data?.length ? (
              <ul className="divide-y divide-champagne/40 text-xs">
                {(provisionalRes.data ?? []).map((b) => (
                  <li key={b.id} className="py-2">
                    <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-950">Provisional</span>{" "}
                    <b>#{b.booking_no}</b> {(b.customers as unknown as { full_name: string } | null)?.full_name} · {fmtDate(b.start_at)}
                  </li>
                ))}
                {(upcomingBookingsRes.data ?? []).map((b) => (
                  <li key={b.id} className="py-2">
                    <span className="rounded bg-royal/10 px-1.5 py-0.5 text-[10px] font-medium text-royal">Event</span>{" "}
                    <b>#{b.booking_no}</b> {(b.customers as unknown as { full_name: string } | null)?.full_name} · {fmtDate(b.start_at)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">No upcoming events in the next 7 days.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
