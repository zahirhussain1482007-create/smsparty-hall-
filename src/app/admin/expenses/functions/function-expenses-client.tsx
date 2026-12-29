"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Edit3, Eye, Loader2, Lock, Plus, Trash2, Unlock, X } from "lucide-react";
import { PAYMENT_MODES } from "@/lib/constants";
import { btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import {
  closeFunctionStatement,
  deleteFunctionExpense,
  reopenFunctionStatement,
  saveFunctionExpense,
} from "../actions";

export type FnExpenseRow = {
  id: string;
  booking_id: string;
  category_id: string | null;
  team_id: string | null;
  team_name_snapshot: string | null;
  category_name: string;
  assigned_to_name: string | null;
  description: string | null;
  quantity: number | null;
  unit_name: string | null;
  unit_rate: number | null;
  amount: number;
  payment_mode: string;
  payment_date: string;
  payment_status: "paid" | "pending";
  notes: string | null;
  proof_path: string | null;
};

export type FnCategoryOption = {
  id: string;
  name: string;
  expense_type: "fixed" | "quantity";
  unit_name: string | null;
  default_rate: number | null;
};

export type FnTeamOption = {
  id: string;
  name: string;
  team_head: string | null;
  category_id: string | null;
};

export function FunctionExpensesClient({
  booking,
  expenses,
  categories,
  teams,
  closure,
  financials,
}: {
  booking: {
    id: string;
    booking_no: number;
    customer_name: string;
    event_category: string;
    event_date: string;
    session: string;
    floors: string;
    final_amount: number;
  };
  expenses: FnExpenseRow[];
  categories: FnCategoryOption[];
  teams: FnTeamOption[];
  closure: { is_closed: boolean; closed_at: string | null; reopen_reason: string | null } | null;
  financials: {
    received: number;
    pendingBalance: number;
    vendorCosts: number;
  };
}) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FnExpenseRow | null>(null);
  const [viewing, setViewing] = useState<FnExpenseRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<FnExpenseRow | null>(null);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Controlled modal fields for instant calculation & team head autofill
  const [selCatId, setSelCatId] = useState<string>("");
  const [selTeamId, setSelTeamId] = useState<string>("");
  const [personName, setPersonName] = useState<string>("");
  const [qtyStr, setQtyStr] = useState<string>("1");
  const [rateStr, setRateStr] = useState<string>("");
  const [amountStr, setAmountStr] = useState<string>("");

  const isClosed = Boolean(closure?.is_closed);
  const totalFnExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const paidFnExpenses = expenses.filter((e) => e.payment_status === "paid").reduce((s, e) => s + e.amount, 0);
  const pendingFnExpenses = expenses.filter((e) => e.payment_status === "pending").reduce((s, e) => s + e.amount, 0);
  const operatingSurplus = financials.received - totalFnExpenses;

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selCatId) ?? null,
    [categories, selCatId]
  );

  const isQuantityCategory = selectedCategory?.expense_type === "quantity";

  const matchingTeams = useMemo(() => {
    if (!selectedCategory) return teams;
    const linked = teams.filter((t) => t.category_id === selectedCategory.id);
    if (linked.length) return linked;
    if (/cleaning/i.test(selectedCategory.name)) {
      return teams.filter((t) => /cleaning/i.test(t.name));
    }
    return teams;
  }, [teams, selectedCategory]);

  const computedAmount = useMemo(() => {
    if (!isQuantityCategory) return Number(amountStr || 0);
    const q = Number(qtyStr || 0);
    const r = Number(rateStr || 0);
    return Number((q * r).toFixed(2));
  }, [isQuantityCategory, amountStr, qtyStr, rateStr]);

  // Bottom category breakdown totals
  const breakdown = useMemo(() => {
    let cleaning = 0;
    let garbage = 0;
    let lift = 0;
    let manager = 0;
    let parking = 0;
    let other = 0;

    for (const e of expenses) {
      const n = e.category_name.toLowerCase();
      if (n.includes("cleaning")) cleaning += e.amount;
      else if (n.includes("garbage")) garbage += e.amount;
      else if (n.includes("lift") || n.includes("laptop")) lift += e.amount;
      else if (n.includes("manager")) manager += e.amount;
      else if (n.includes("parking") || n.includes("watchman")) parking += e.amount;
      else other += e.amount;
    }

    return { cleaning, garbage, lift, manager, parking, other, grand: totalFnExpenses };
  }, [expenses, totalFnExpenses]);

  function openAdd() {
    setEditing(null);
    setErr(null);
    const first = categories[0];
    setSelCatId(first?.id ?? "");
    setSelTeamId("");
    setPersonName("");
    setQtyStr("1");
    setRateStr(first?.default_rate !== null && first?.default_rate !== undefined ? String(first.default_rate) : "");
    setAmountStr("");
    setModalOpen(true);
  }

  function openEdit(row: FnExpenseRow) {
    setEditing(row);
    setErr(null);
    setSelCatId(row.category_id ?? "");
    setSelTeamId(row.team_id ?? "");
    setPersonName(row.assigned_to_name ?? "");
    setQtyStr(row.quantity !== null ? String(row.quantity) : "1");
    setRateStr(row.unit_rate !== null ? String(row.unit_rate) : "");
    setAmountStr(String(row.amount));
    setModalOpen(true);
  }

  function handleCategoryChange(catId: string) {
    setSelCatId(catId);
    setSelTeamId("");
    const cat = categories.find((c) => c.id === catId);
    if (cat?.expense_type === "quantity") {
      setQtyStr("1");
      setRateStr(cat.default_rate !== null && cat.default_rate !== undefined ? String(cat.default_rate) : "50");
    } else {
      setRateStr("");
    }
  }

  function handleTeamChange(teamId: string) {
    setSelTeamId(teamId);
    const t = teams.find((x) => x.id === teamId);
    if (t?.team_head) {
      setPersonName(t.team_head);
    }
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr(null);
    const fd = new FormData(e.currentTarget);
    if (selectedCategory) fd.set("category_name", selectedCategory.name);
    if (isQuantityCategory) {
      fd.set("unit_name", selectedCategory?.unit_name ?? "Unit");
      fd.set("amount", String(computedAmount));
    } else {
      fd.delete("quantity");
      fd.delete("unit_rate");
      fd.delete("unit_name");
    }
    const selTeamObj = teams.find((t) => t.id === selTeamId);
    if (selTeamObj) {
      fd.set("team_name_snapshot", selTeamObj.name);
    }

    start(async () => {
      const res = await saveFunctionExpense(fd);
      if (!res.ok) {
        setErr(res.error ?? "Failed to save expense");
        return;
      }
      setModalOpen(false);
      router.refresh();
    });
  }

  function handleDelete() {
    if (!confirmDelete) return;
    const row = confirmDelete;
    start(async () => {
      try {
        await deleteFunctionExpense(row.id, booking.id);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Failed to delete");
      }
      setConfirmDelete(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Event Expense Register Header */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-champagne/60 bg-white/95 p-5 shadow-sm">
        <div className="grid flex-1 gap-4 sm:grid-cols-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Booking ID</p>
            <p className="mt-0.5 font-semibold text-plum">#{String(booking.booking_no).padStart(3, "0")}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Customer</p>
            <p className="mt-0.5 font-semibold text-plum">{booking.customer_name}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Event</p>
            <p className="mt-0.5 font-medium text-plum">{booking.event_category}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Function Date &amp; Floor</p>
            <p className="mt-0.5 text-sm text-plum">
              {fmtDate(booking.event_date)} · <span className="capitalize">{booking.session}</span> ({booking.floors})
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Total Function Expenses</p>
            <p className="money mt-0.5 text-lg font-bold text-plum">{inr(totalFnExpenses)}</p>
          </div>
        </div>
        {!isClosed && (
          <button type="button" onClick={openAdd} className={btn.primary}>
            <Plus className="h-4 w-4" />
            Add Expense
          </button>
        )}
      </section>

      {/* Function Expense Register Table */}
      <section className="overflow-hidden rounded-xl border border-champagne/60 bg-white/90 shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-champagne/40 px-5 py-3.5">
          <h3 className="font-heading text-base font-semibold text-plum">
            Function Expense Register ({expenses.length})
          </h3>
          <div className="flex gap-4 text-xs">
            <span>Total: <b className="money text-plum">{inr(totalFnExpenses)}</b></span>
            <span>Paid: <b className="money text-emerald-700">{inr(paidFnExpenses)}</b></span>
            <span>Pending: <b className="money text-amber-800">{inr(pendingFnExpenses)}</b></span>
          </div>
        </header>

        {!expenses.length ? (
          <p className="p-8 text-center text-sm text-muted">
            No function expenses recorded for this booking yet. Click <strong>Add Expense</strong> to start logging.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className={`${tableCls.table} min-w-[780px]`}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Category</th>
                  <th className={tableCls.th}>Team / Responsible Person</th>
                  <th className={tableCls.th}>Quantity</th>
                  <th className={tableCls.th}>Unit Rate</th>
                  <th className={`${tableCls.th} text-right`}>Amount</th>
                  <th className={tableCls.th}>Notes</th>
                  <th className={`${tableCls.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {expenses.map((row) => (
                  <tr key={row.id} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-semibold text-plum`}>
                      {row.category_name}
                      <div className="mt-0.5 text-[11px] font-normal text-muted">
                        {fmtDate(row.payment_date)} ·{" "}
                        <span className={row.payment_status === "paid" ? "text-emerald-700 font-medium" : "text-amber-700 font-medium"}>
                          {row.payment_status === "paid" ? "Paid" : "Pending"}
                        </span>
                      </div>
                    </td>
                    <td className={`${tableCls.td} text-plum`}>
                      {row.team_name_snapshot && (
                        <div className="text-xs font-medium text-royal">{row.team_name_snapshot}</div>
                      )}
                      <div>{row.assigned_to_name || "—"}</div>
                    </td>
                    <td className={tableCls.td}>
                      {row.quantity !== null ? `${row.quantity} ${row.unit_name ?? ""}` : "—"}
                    </td>
                    <td className={tableCls.td}>
                      {row.unit_rate !== null ? `${inr(row.unit_rate)}${row.unit_name ? ` / ${row.unit_name}` : ""}` : "—"}
                    </td>
                    <td className={`${tableCls.td} money text-right font-bold text-plum`}>{inr(row.amount)}</td>
                    <td className={`${tableCls.td} max-w-[200px] truncate text-xs text-muted`}>
                      {row.notes || row.description || "—"}
                    </td>
                    <td className={`${tableCls.td} text-right`}>
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewing(row)}
                          className="rounded p-1 text-plum hover:bg-ivory"
                          aria-label="View Details"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {!isClosed && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="rounded p-1 text-royal hover:bg-ivory"
                              aria-label="Edit"
                              title="Edit"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(row)}
                              className="rounded p-1 text-danger hover:bg-danger/10"
                              aria-label="Delete"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Bottom Category-wise Summary */}
        <div className="border-t border-champagne/40 bg-ivory/60 px-5 py-4">
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4 lg:grid-cols-7">
            <div className="rounded-lg bg-white p-2.5 shadow-2xs">
              <div className="text-[11px] text-muted">Cleaning Expenses</div>
              <div className="money mt-0.5 font-semibold text-plum">{inr(breakdown.cleaning)}</div>
            </div>
            <div className="rounded-lg bg-white p-2.5 shadow-2xs">
              <div className="text-[11px] text-muted">Garbage Expenses</div>
              <div className="money mt-0.5 font-semibold text-plum">{inr(breakdown.garbage)}</div>
            </div>
            <div className="rounded-lg bg-white p-2.5 shadow-2xs">
              <div className="text-[11px] text-muted">Lift Operator</div>
              <div className="money mt-0.5 font-semibold text-plum">{inr(breakdown.lift)}</div>
            </div>
            <div className="rounded-lg bg-white p-2.5 shadow-2xs">
              <div className="text-[11px] text-muted">Manager Allowance</div>
              <div className="money mt-0.5 font-semibold text-plum">{inr(breakdown.manager)}</div>
            </div>
            <div className="rounded-lg bg-white p-2.5 shadow-2xs">
              <div className="text-[11px] text-muted">Parking Expenses</div>
              <div className="money mt-0.5 font-semibold text-plum">{inr(breakdown.parking)}</div>
            </div>
            <div className="rounded-lg bg-white p-2.5 shadow-2xs">
              <div className="text-[11px] text-muted">Other Expenses</div>
              <div className="money mt-0.5 font-semibold text-plum">{inr(breakdown.other)}</div>
            </div>
            <div className="rounded-lg border border-champagne bg-[#302039] p-2.5 text-white shadow-2xs">
              <div className="text-[11px] text-champagne">Grand Total</div>
              <div className="money mt-0.5 text-sm font-bold">{inr(breakdown.grand)}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Function Closing Statement */}
      <section className="rounded-xl border border-champagne bg-white/95 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-champagne/40 pb-3">
          <div>
            <h3 className="font-heading text-lg font-semibold text-plum">Function Closing Statement</h3>
            <p className="text-xs text-muted">
              Operating Surplus uses actual customer collections minus function expenses. Unpaid customer balances are tracked separately.
            </p>
          </div>
          {isClosed ? (
            <button type="button" onClick={() => setReopenOpen(true)} className={btn.secondary}>
              <Unlock className="h-4 w-4" /> Reopen Statement
            </button>
          ) : (
            <form action={closeFunctionStatement}>
              <input type="hidden" name="booking_id" value={booking.id} />
              <button className={btn.royal}>
                <Lock className="h-4 w-4 text-[#D6B875]" /> Close Function Statement
              </button>
            </form>
          )}
        </div>

        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-lg bg-ivory p-3">
            <dt className="text-[11px] uppercase text-muted">Final Booking Value</dt>
            <dd className="money mt-1 text-lg font-bold text-plum">{inr(booking.final_amount)}</dd>
          </div>
          <div className="rounded-lg bg-ivory p-3">
            <dt className="text-[11px] uppercase text-muted">Actual Received</dt>
            <dd className="money mt-1 text-lg font-bold text-emerald-800">{inr(financials.received)}</dd>
          </div>
          <div className="rounded-lg bg-ivory p-3">
            <dt className="text-[11px] uppercase text-muted">Customer Pending</dt>
            <dd
              className="money mt-1 text-lg font-bold"
              style={{ color: financials.pendingBalance > 0 ? "#DC2626" : "#16834A" }}
            >
              {inr(financials.pendingBalance)}
            </dd>
          </div>
          <div className="rounded-lg bg-ivory p-3">
            <dt className="text-[11px] uppercase text-muted">Function Expenses</dt>
            <dd className="money mt-1 text-lg font-bold text-danger">{inr(totalFnExpenses)}</dd>
          </div>
          <div className="rounded-lg bg-ivory p-3">
            <dt className="text-[11px] uppercase text-muted">Vendor Costs (Sep.)</dt>
            <dd className="money mt-1 text-lg font-bold text-muted">{inr(financials.vendorCosts)}</dd>
          </div>
          <div className="rounded-lg border border-champagne bg-[#302039] p-3 text-white">
            <dt className="text-[11px] uppercase text-champagne">Operating Surplus</dt>
            <dd className="money mt-1 text-lg font-bold">{inr(operatingSurplus)}</dd>
          </div>
        </dl>
      </section>

      {/* Quick Add / Edit Expense Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-plum/50 p-4 backdrop-blur-xs">
          <form onSubmit={handleSave} className="w-full max-w-lg space-y-3.5 rounded-xl border border-champagne bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-champagne/40 pb-2">
              <h3 className="font-heading text-lg font-semibold text-plum">
                {editing ? "Edit Function Expense" : "Add Function Expense"}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded p-1 text-muted hover:bg-ivory">
                <X className="h-4 w-4" />
              </button>
            </div>
            {err && <p className="rounded bg-danger/10 p-2 text-xs text-danger">{err}</p>}
            <input type="hidden" name="id" value={editing?.id ?? ""} />
            <input type="hidden" name="booking_id" value={booking.id} />

            {/* 1. Expense Category */}
            <div>
              <label className="mb-1 block text-xs font-medium text-plum">1. Expense Category *</label>
              <select
                name="category_id"
                required
                value={selCatId}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className={inputCls}
              >
                <option value="" disabled>Select category…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.expense_type === "quantity" && c.default_rate ? `(₹${c.default_rate}/${c.unit_name ?? "unit"})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Team & Team Head / Responsible Person */}
            <div className="grid gap-3 sm:grid-cols-2">
              {matchingTeams.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">Team (optional)</label>
                  <select
                    name="team_id"
                    value={selTeamId}
                    onChange={(e) => handleTeamChange(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Select team…</option>
                    {matchingTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}{t.team_head ? ` (${t.team_head})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className={matchingTeams.length > 0 ? "" : "sm:col-span-2"}>
                <label className="mb-1 block text-xs font-medium text-plum">2. Team Head / Responsible Person *</label>
                <input
                  name="assigned_to_name"
                  required
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="Enter team head or person name"
                  className={inputCls}
                />
              </div>
            </div>

            {/* 3 & 4. Quantity / Rate or Fixed Amount */}
            {isQuantityCategory ? (
              <div className="grid gap-3 rounded-lg border border-champagne/60 bg-ivory p-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">
                    Quantity ({selectedCategory?.unit_name ?? "Units"}) *
                  </label>
                  <input
                    name="quantity"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={qtyStr}
                    onChange={(e) => setQtyStr(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">Rate (₹) *</label>
                  <input
                    name="unit_rate"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={rateStr}
                    onChange={(e) => setRateStr(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">Calculated Amount</label>
                  <div className="rounded-lg border border-champagne bg-white px-3 py-2 text-sm font-bold text-plum">
                    {inr(computedAmount)}
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-plum">3. Amount (₹) *</label>
                <input
                  name="amount"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  placeholder="0.00"
                  className={inputCls}
                />
              </div>
            )}

            {/* Payment Status & Date */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-muted">Payment Status</label>
                <select name="payment_status" defaultValue={editing?.payment_status ?? "paid"} className={inputCls}>
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted">Payment Mode</label>
                <select name="payment_mode" defaultValue={editing?.payment_mode ?? "cash"} className={inputCls}>
                  {PAYMENT_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted">Date</label>
                <input
                  name="payment_date"
                  type="date"
                  defaultValue={editing?.payment_date ?? new Date().toISOString().slice(0, 10)}
                  className={inputCls}
                />
              </div>
            </div>

            {/* 5. Notes */}
            <div>
              <label className="mb-1 block text-xs font-medium text-plum">Notes (optional)</label>
              <textarea
                name="notes"
                rows={2}
                defaultValue={editing?.notes ?? ""}
                placeholder="Any quick remarks…"
                className={inputCls}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className={btn.secondary}>
                Cancel
              </button>
              <button type="submit" disabled={pending} className={btn.primary}>
                {pending && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Expense
              </button>
            </div>
          </form>
        </div>
      )}

      {/* View Expense Details Modal */}
      {viewing && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-plum/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md space-y-4 rounded-xl border border-champagne bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-champagne/40 pb-2">
              <h3 className="font-heading text-lg font-semibold text-plum">Expense Record Snapshot</h3>
              <button type="button" onClick={() => setViewing(null)} className="rounded p-1 text-muted hover:bg-ivory">
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="space-y-2 rounded-lg bg-ivory p-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Category</dt>
                <dd className="font-semibold text-plum">{viewing.category_name}</dd>
              </div>
              {viewing.team_name_snapshot && (
                <div className="flex justify-between">
                  <dt className="text-muted">Team</dt>
                  <dd className="font-medium text-plum">{viewing.team_name_snapshot}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-muted">Responsible Person</dt>
                <dd className="font-medium text-plum">{viewing.assigned_to_name || "—"}</dd>
              </div>
              {viewing.quantity !== null && (
                <div className="flex justify-between">
                  <dt className="text-muted">Quantity &amp; Rate</dt>
                  <dd className="font-medium text-plum">
                    {viewing.quantity} {viewing.unit_name ?? ""} × {inr(viewing.unit_rate ?? 0)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between border-t border-champagne/40 pt-2">
                <dt className="text-muted">Total Amount</dt>
                <dd className="money font-bold text-plum">{inr(viewing.amount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Status &amp; Date</dt>
                <dd className="capitalize text-plum">
                  {viewing.payment_status} · {fmtDate(viewing.payment_date)} ({viewing.payment_mode})
                </dd>
              </div>
              {(viewing.notes || viewing.description) && (
                <div className="border-t border-champagne/40 pt-2 text-xs text-muted">
                  Notes: {viewing.notes || viewing.description}
                </div>
              )}
            </dl>
            <div className="flex justify-end">
              <button type="button" onClick={() => setViewing(null)} className={btn.royal}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-plum/50 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-xl border border-danger/30 bg-white p-6 shadow-2xl">
            <h4 className="font-heading text-lg font-semibold text-plum">Delete Expense?</h4>
            <p className="text-sm text-muted">
              Remove <b>{confirmDelete.category_name}</b> ({inr(confirmDelete.amount)})? This action will be recorded in the audit log.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(null)} className={btn.secondary}>Cancel</button>
              <button
                type="button"
                disabled={pending}
                onClick={handleDelete}
                className="rounded-lg bg-danger px-4 py-2 text-sm font-medium text-white hover:bg-danger/90"
              >
                {pending ? "Deleting…" : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reopen Statement Modal */}
      {reopenOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-plum/50 p-4">
          <form
            action={async (fd) => {
              await reopenFunctionStatement(fd);
              setReopenOpen(false);
              router.refresh();
            }}
            className="w-full max-w-md space-y-4 rounded-xl border border-champagne bg-white p-6 shadow-2xl"
          >
            <h4 className="font-heading text-lg font-semibold text-plum">Reopen Function Statement</h4>
            <p className="text-xs text-muted">Reopening a closed statement is logged in the Admin audit trail.</p>
            <input type="hidden" name="booking_id" value={booking.id} />
            <textarea name="reason" required rows={2} placeholder="Reason for reopening…" className={inputCls} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReopenOpen(false)} className={btn.secondary}>Cancel</button>
              <button className={btn.royal}>Confirm Reopen</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
