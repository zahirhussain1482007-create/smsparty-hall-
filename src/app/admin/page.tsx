import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, Metric, PageHeader, StatusBadge, btn, fmtDate, inr } from "@/components/ui";
import { BarChart } from "@/components/charts";
import type { EnquiryStatus } from "@/lib/constants";

export default async function Dashboard() {
  const supabase = await createClient();
  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const nowMs = nowDate.getTime();

  const [
    total,
    converted,
    active,
    confirmed,
    upcoming,
    balances,
    payments,
    commissions,
    commPaid,
    recentEnq,
    upcomingBookings,
    pendingTasks,
    recentPayments,
  ] = await Promise.all([
    count(supabase.from("enquiries").select("id", { count: "exact", head: true }).is("deleted_at", null)),
    count(supabase.from("enquiries").select("id", { count: "exact", head: true }).is("deleted_at", null).eq("status", "converted")),
    count(supabase.from("enquiries").select("id", { count: "exact", head: true }).is("deleted_at", null).in("status", ["follow_up", "interested", "negotiation"])),
    count(supabase.from("bookings").select("id", { count: "exact", head: true }).is("deleted_at", null).eq("status", "confirmed")),
    count(supabase.from("bookings").select("id", { count: "exact", head: true }).is("deleted_at", null).in("status", ["confirmed", "provisional"]).gte("start_at", nowIso)),
    supabase.from("booking_balances").select("pending_balance, net_received"),
    supabase.from("payments").select("kind, amount, txn_date"),
    supabase.from("vendor_commissions").select("id, expected_amount, status").neq("status", "cancelled"),
    supabase.from("vendor_commission_payments").select("commission_id, amount"),
    supabase
      .from("enquiries")
      .select("id, event_type, event_date, status, created_at, customers(full_name, phone)")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("bookings")
      .select("id, booking_no, event_category, start_at, status, customers(full_name), halls(name)")
      .is("deleted_at", null)
      .in("status", ["confirmed", "provisional"])
      .gte("start_at", nowIso)
      .order("start_at", { ascending: true })
      .limit(5),
    supabase
      .from("tasks")
      .select("id, title, due_at, priority, customers(full_name)")
      .in("status", ["open", "in_progress"])
      .order("due_at", { ascending: true })
      .limit(5),
    supabase
      .from("payments")
      .select("id, txn_no, kind, amount, txn_date, customers(full_name)")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const outstanding = (balances.data ?? []).reduce((s, r) => s + Math.max(Number(r.pending_balance), 0), 0);
  const collected = (payments.data ?? []).reduce(
    (s, p) => s + (p.kind === "refund" ? -Number(p.amount) : Number(p.amount)),
    0,
  );
  const commReceived = (commPaid.data ?? []).reduce((s, p) => s + Number(p.amount), 0);
  const commExpected = (commissions.data ?? []).reduce((s, c) => s + Number(c.expected_amount ?? 0), 0);
  const commReceivable = Math.max(commExpected - commReceived, 0);
  const rate = total ? `${Math.round((converted / total) * 100)}%` : "—";

  const monthMap = new Map<string, number>();
  (payments.data ?? []).forEach((p) => {
    const m = p.txn_date.slice(0, 7);
    monthMap.set(m, (monthMap.get(m) ?? 0) + (p.kind === "refund" ? -Number(p.amount) : Number(p.amount)));
  });
  const monthlyData = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([label, value]) => ({ label, value }));

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle="Live figures from your database. Nothing here is estimated or sample data."
        action={
          <div className="flex gap-2">
            <Link href="/admin/bookings/new" className={btn.secondary}>New Booking</Link>
            <Link href="/admin/enquiries/new" className={btn.primary}><Plus className="h-4 w-4" />Add New Enquiry</Link>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Total Enquiries" value={total} hint={`Conversion rate ${rate}`} />
        <Metric label="Active Follow-ups" value={active} hint="Follow-up, interested, negotiation" />
        <Metric label="Confirmed Bookings" value={confirmed} />
        <Metric label="Upcoming Events" value={upcoming} />
        <Metric label="Customer Outstanding" value={inr(outstanding)} />
        <Metric label="Booking Collections" value={inr(collected)} hint="Net of refunds" />
        <Metric label="Commission Receivable" value={inr(commReceivable)} hint="Expected, not yet received" />
        <Metric label="Commission Collected" value={inr(commReceived)} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card
          title="Recent Enquiries"
          action={<Link href="/admin/enquiries" className="text-sm text-royal hover:underline">View all</Link>}
        >
          {recentEnq.data?.length ? (
            <ul className="divide-y divide-champagne/40">
              {recentEnq.data.map((e) => {
                const c = e.customers as unknown as { full_name: string; phone: string } | null;
                return (
                  <li key={e.id}>
                    <Link href={`/admin/enquiries/${e.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-ivory/60">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{c?.full_name}</p>
                        <p className="text-xs text-muted">{e.event_type} · {fmtDate(e.event_date)} · {c?.phone}</p>
                      </div>
                      <StatusBadge status={e.status as EnquiryStatus} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              title="No enquiries yet"
              hint="Enquiries from the public website and those you add here will appear in this list."
              action={{ href: "/admin/enquiries/new", label: "Add New Enquiry" }}
            />
          )}
        </Card>

        <Card
          title="Upcoming Events"
          action={<Link href="/admin/calendar" className="text-sm text-royal hover:underline">Calendar</Link>}
        >
          {upcomingBookings.data?.length ? (
            <ul className="divide-y divide-champagne/40">
              {upcomingBookings.data.map((b) => {
                const c = b.customers as unknown as { full_name: string } | null;
                const h = b.halls as unknown as { name: string } | null;
                return (
                  <li key={b.id}>
                    <Link href={`/admin/bookings/${b.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:bg-ivory/60">
                      <div>
                        <p className="font-medium">#{b.booking_no} · {c?.full_name}</p>
                        <p className="text-xs text-muted">{h?.name} · {b.event_category} · {fmtDate(b.start_at)}</p>
                      </div>
                      <span className="rounded-full bg-royal/10 px-2.5 py-0.5 text-xs capitalize text-royal">{b.status}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="No upcoming bookings" action={{ href: "/admin/bookings/new", label: "New Booking" }} />
          )}
        </Card>

        <Card
          title="Pending Tasks"
          action={<Link href="/admin/tasks" className="text-sm text-royal hover:underline">All tasks</Link>}
        >
          {pendingTasks.data?.length ? (
            <ul className="divide-y divide-champagne/40">
              {pendingTasks.data.map((t) => {
                const c = t.customers as unknown as { full_name: string } | null;
                const overdue = new Date(t.due_at).getTime() < nowMs;
                return (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div>
                      <p className="font-medium">{t.title}</p>
                      <p className="text-xs text-muted">
                        {c?.full_name ? `${c.full_name} · ` : ""}Due {fmtDate(t.due_at)}
                      </p>
                    </div>
                    {overdue && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-xs text-danger">Overdue</span>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="No pending tasks" action={{ href: "/admin/tasks", label: "Create Task" }} />
          )}
        </Card>

        <Card
          title="Monthly Collections"
          action={<Link href="/admin/reports" className="text-sm text-royal hover:underline">Full reports</Link>}
        >
          <BarChart data={monthlyData} color="#3c1e4b" emptyTitle="No collections recorded yet" />
        </Card>

        <Card
          title="Recent Payment Transactions"
          className="lg:col-span-2"
          action={<Link href="/admin/payments" className="text-sm text-royal hover:underline">All payments</Link>}
        >
          {recentPayments.data?.length ? (
            <ul className="divide-y divide-champagne/40 text-sm">
              {recentPayments.data.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2.5">
                  <span>
                    <b>TXN-{p.txn_no}</b> · {(p.customers as unknown as { full_name: string } | null)?.full_name} ·{" "}
                    <span className="capitalize text-muted">{p.kind} ({fmtDate(p.txn_date)})</span>
                  </span>
                  <span className="money">{p.kind === "refund" ? "−" : ""}{inr(Number(p.amount))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No payments yet" />
          )}
        </Card>
      </div>
    </>
  );
}
