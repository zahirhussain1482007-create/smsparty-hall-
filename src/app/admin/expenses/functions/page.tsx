import Link from "next/link";
import { Search } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, Metric, PageHeader, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { FunctionExpensesClient, type FnExpenseRow } from "./function-expenses-client";

export const dynamic = "force-dynamic";

export default async function FunctionExpensesPage({ searchParams }: {
  searchParams: Promise<{ booking?: string; q?: string; from?: string; to?: string; status?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const from = (sp.from ?? "").trim();
  const to = (sp.to ?? "").trim();
  const statusFilter = (sp.status ?? "").trim();
  const supabase = await createClient();

  const [bookingsRes, catsRes, teamsRes, allFnExpRes, allClosuresRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, booking_no, event_category, start_at, total_amount, status, deleted_at, customers(full_name), halls(name)")
      .order("booking_no", { ascending: false }),
    supabase
      .from("expense_categories")
      .select("id, name, expense_type, unit_name, default_rate")
      .eq("is_active", true)
      .is("deleted_at", null)
      .in("scope", ["function", "both"])
      .order("name"),
    supabase
      .from("expense_teams")
      .select("id, name, team_head, category_id, expense_team_members(name, role_label, phone)")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("name"),
    supabase
      .from("function_expenses")
      .select("booking_id, amount, payment_status")
      .is("deleted_at", null),
    supabase
      .from("function_expense_closures")
      .select("booking_id, is_closed"),
  ]);

  let rawBookings = bookingsRes.data;
  if (bookingsRes.error) {
    const fallback = await supabase
      .from("bookings")
      .select("id, booking_no, event_category, start_at, total_amount, status, customers(full_name), halls(name)")
      .order("booking_no", { ascending: false });
    rawBookings = (fallback.data ?? []).map((b) => ({ ...b, deleted_at: null }));
  }

  // Aggregate total & pending function expenses per booking
  const expByBooking = new Map<string, { total: number; pending: number; count: number }>();
  for (const e of allFnExpRes.data ?? []) {
    const prev = expByBooking.get(e.booking_id) ?? { total: 0, pending: 0, count: 0 };
    const amt = Number(e.amount || 0);
    expByBooking.set(e.booking_id, {
      total: prev.total + amt,
      pending: prev.pending + (e.payment_status === "pending" ? amt : 0),
      count: prev.count + 1,
    });
  }

  const closedMap = new Map<string, boolean>();
  for (const c of allClosuresRes.data ?? []) {
    closedMap.set(c.booking_id, Boolean(c.is_closed));
  }

  // Keep active bookings + any archived/deleted bookings that already have financial expense records
  const allSyncedBookings = (rawBookings ?? []).filter(
    (b) => !b.deleted_at || expByBooking.has(b.id)
  );
  const bookings = allSyncedBookings.filter((b) => {
    const cname = (b.customers as unknown as { full_name: string } | null)?.full_name ?? "";
    const evDate = b.start_at.slice(0, 10);
    if (q && !cname.toLowerCase().includes(q) && !b.event_category.toLowerCase().includes(q) && !String(b.booking_no).includes(q.replace(/^#/, ""))) {
      return false;
    }
    if (from && evDate < from) return false;
    if (to && evDate > to) return false;
    if (statusFilter === "closed" && !(closedMap.get(b.id) ?? false)) return false;
    if (statusFilter === "open" && (closedMap.get(b.id) ?? false)) return false;
    if (statusFilter === "cancelled" && b.status !== "cancelled") return false;
    return true;
  });

  const selectedId = sp.booking || bookings[0]?.id || allSyncedBookings[0]?.id || "";
  const selectedBooking = allSyncedBookings.find((b) => b.id === selectedId) ?? null;

  let expenses: FnExpenseRow[] = [];
  let closure: { is_closed: boolean; closed_at: string | null; reopen_reason: string | null } | null = null;
  let floorText = "Main Hall";
  let received = 0;
  let pendingBalance = 0;
  let vendorCosts = 0;

  if (selectedBooking) {
    const [expRes, cloRes, bfRes, balRes, vaRes] = await Promise.all([
      supabase
        .from("function_expenses")
        .select("*")
        .eq("booking_id", selectedBooking.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: false }),
      supabase.from("function_expense_closures").select("is_closed, closed_at, reopen_reason").eq("booking_id", selectedBooking.id).maybeSingle(),
      supabase.from("booking_floors").select("floors(name)").eq("booking_id", selectedBooking.id),
      supabase.from("booking_balances").select("net_received, pending_balance").eq("booking_id", selectedBooking.id).maybeSingle(),
      supabase.from("vendor_agreements").select("agreed_vendor_amount").eq("booking_id", selectedBooking.id),
    ]);

    expenses = (expRes.data ?? []).map((e) => ({
      id: e.id,
      booking_id: e.booking_id,
      category_id: e.category_id,
      team_id: e.team_id,
      team_name_snapshot: e.team_name_snapshot ?? null,
      category_name: e.category_name,
      assigned_to_name: e.assigned_to_name,
      description: e.description,
      quantity: e.quantity !== null && e.quantity !== undefined ? Number(e.quantity) : null,
      unit_name: e.unit_name ?? null,
      unit_rate: e.unit_rate !== null && e.unit_rate !== undefined ? Number(e.unit_rate) : null,
      amount: Number(e.amount),
      payment_mode: e.payment_mode,
      payment_date: e.payment_date,
      payment_status: e.payment_status as "paid" | "pending",
      notes: e.notes,
      proof_path: e.proof_path,
    }));
    closure = cloRes.data ?? null;
    const fNames = Array.from(
      new Set((bfRes.data ?? []).map((f) => (f.floors as unknown as { name: string } | null)?.name).filter(Boolean)),
    );
    if (fNames.length) floorText = fNames.join(", ");
    else floorText = (selectedBooking.halls as unknown as { name: string } | null)?.name ?? "Main Hall";

    received = Number(balRes.data?.net_received ?? 0);
    pendingBalance = Math.max(Number(balRes.data?.pending_balance ?? selectedBooking.total_amount), 0);
    vendorCosts = (vaRes.data ?? []).reduce((s, a) => s + Number(a.agreed_vendor_amount ?? 0), 0);
  }

  const selectedStats = selectedBooking ? expByBooking.get(selectedBooking.id) ?? { total: 0, pending: 0, count: 0 } : { total: 0, pending: 0, count: 0 };
  const selectedPaid = Math.max(selectedStats.total - selectedStats.pending, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Function Expenses"
        subtitle="Automatically synchronized with all bookings & events. Click any event row to manage expenses."
        action={<Link href="/admin/expenses" className={btn.secondary}>Back to Expense Dashboard</Link>}
      />

      {!bookings.length ? (
        <Card>
          <EmptyState title="No bookings found" hint="Create a booking in the Booking Calendar to automatically sync it here." />
        </Card>
      ) : (
        <>
          {/* Event-wise Expense Management Table */}
          <form className="flex flex-wrap items-end gap-2.5 rounded-xl border border-champagne/60 bg-white/90 p-4 shadow-xs">
            <div className="relative min-w-[200px] flex-1">
              <label className="mb-1 block text-[11px] font-medium text-muted">Search Customer, Event or Booking #</label>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
                <input name="q" defaultValue={sp.q ?? ""} placeholder="Search name, event, or #1..." className={`${inputCls} pl-9`} />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">From Date</label>
              <input type="date" name="from" defaultValue={from} className={`${inputCls} w-auto`} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">To Date</label>
              <input type="date" name="to" defaultValue={to} className={`${inputCls} w-auto`} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">Statement Status</label>
              <select name="status" defaultValue={statusFilter} className={`${inputCls} w-auto`}>
                <option value="">All Status</option>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <button type="submit" className={btn.royal}>Filter</button>
            {(q || from || to || statusFilter) && (
              <Link href="/admin/expenses/functions" className={btn.secondary}>Reset</Link>
            )}
          </form>

          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-champagne/40 px-5 py-3.5">
              <div>
                <h2 className="text-base font-semibold text-plum">Event-wise Expense Management</h2>
                <p className="text-xs text-muted">All events from the Booking Calendar appear here automatically. Click an event to view or add expenses.</p>
              </div>
              <span className="rounded-full bg-lavender px-3 py-1 text-xs font-medium text-plum">
                {bookings.length} Synced Events
              </span>
            </div>
            <div className={tableCls.wrap}>
              <table className={tableCls.table}>
                <thead className={tableCls.thead}>
                  <tr>
                    <th className={tableCls.th}>Booking ID</th>
                    <th className={tableCls.th}>Customer</th>
                    <th className={tableCls.th}>Event</th>
                    <th className={tableCls.th}>Event Date</th>
                    <th className={tableCls.th}>Total Expenses</th>
                    <th className={tableCls.th}>Status</th>
                    <th className={`${tableCls.th} text-right`}>Action</th>
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  {bookings.slice(0, 25).map((b) => {
                    const stats = expByBooking.get(b.id) ?? { total: 0, pending: 0, count: 0 };
                    const isSelected = b.id === selectedId;
                    const isClosed = closedMap.get(b.id) ?? false;
                    const isCancelled = b.status === "cancelled" || Boolean(b.deleted_at);
                    return (
                      <tr
                        key={b.id}
                        className={`${tableCls.tr} ${isSelected ? "bg-champagne/20" : ""}`}
                      >
                        <td className={`${tableCls.td} font-semibold text-plum`}>
                          #{String(b.booking_no).padStart(3, "0")}
                        </td>
                        <td className={tableCls.td}>
                          {(b.customers as unknown as { full_name: string } | null)?.full_name ?? "—"}
                        </td>
                        <td className={tableCls.td}>{b.event_category}</td>
                        <td className={tableCls.td}>{fmtDate(b.start_at)}</td>
                        <td className={`${tableCls.td} font-semibold text-plum`}>
                          {inr(stats.total)}
                          {stats.pending > 0 && (
                            <span className="ml-1.5 text-xs font-normal text-amber-700">
                              ({inr(stats.pending)} pending)
                            </span>
                          )}
                        </td>
                        <td className={tableCls.td}>
                          <div className="flex flex-wrap gap-1">
                            {isCancelled && (
                              <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 ring-1 ring-red-200">
                                {b.deleted_at ? "Archived" : "Cancelled"}
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
                                isClosed
                                  ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                  : "bg-lavender text-plum ring-champagne/50"
                              }`}
                            >
                              {isClosed ? "Closed" : "Open"}
                            </span>
                          </div>
                        </td>
                        <td className={`${tableCls.td} text-right`}>
                          <Link
                            href={`/admin/expenses/functions?booking=${b.id}`}
                            className={isSelected ? btn.royal : btn.secondary}
                          >
                            {isSelected ? "Selected" : "Open Expenses"}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {selectedBooking && (
            <>
              {(selectedBooking.status === "cancelled" || Boolean(selectedBooking.deleted_at)) && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  <strong>Notice:</strong> This booking is marked as{" "}
                  <span className="font-semibold uppercase">
                    {selectedBooking.deleted_at ? "Archived" : "Cancelled"}
                  </span>
                  . All linked expense records and financial history are preserved below.
                </div>
              )}

              {/* Event Expense Summary (No Operating Cost / Operating Surplus) */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Metric label="Total Booking Amount" value={inr(Number(selectedBooking.total_amount))} />
                <Metric label="Customer Received" value={inr(received)} />
                <Metric label="Total Function Expenses" value={inr(selectedStats.total)} hint={`${selectedStats.count} categories`} />
                <Metric label="Expenses Paid" value={inr(selectedPaid)} />
                <Metric label="Expenses Pending" value={inr(selectedStats.pending)} />
              </div>

              <FunctionExpensesClient
                booking={{
                  id: selectedBooking.id,
                  booking_no: selectedBooking.booking_no,
                  customer_name: (selectedBooking.customers as unknown as { full_name: string } | null)?.full_name ?? "—",
                  event_category: selectedBooking.event_category,
                  event_date: selectedBooking.start_at,
                  session: new Date(selectedBooking.start_at).getHours() < 15 ? "morning" : "evening",
                  floors: floorText,
                  final_amount: Number(selectedBooking.total_amount),
                }}
                expenses={expenses}
                categories={(catsRes.data ?? []).map((c) => ({
                  id: c.id,
                  name: c.name,
                  expense_type: c.expense_type === "quantity" ? "quantity" : "fixed",
                  unit_name: c.unit_name ?? null,
                  default_rate: c.default_rate !== null && c.default_rate !== undefined ? Number(c.default_rate) : null,
                }))}
                teams={(teamsRes.data ?? []).map((t) => ({
                  id: t.id,
                  name: t.name,
                  team_head: t.team_head ?? null,
                  category_id: t.category_id ?? null,
                  members: ((t.expense_team_members ?? []) as { name: string; role_label: string | null; phone: string | null }[]),
                }))}
                closure={closure}
                financials={{ received, pendingBalance, vendorCosts }}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
