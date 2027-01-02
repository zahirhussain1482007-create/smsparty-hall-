"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Lock, Save, Unlock } from "lucide-react";
import { PAYMENT_MODES } from "@/lib/constants";
import { btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import {
  closeFunctionStatement,
  reopenFunctionStatement,
  saveConsolidatedFunctionExpenses,
  type ConsolidatedExpenseItemInput,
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
  members?: { name: string; role_label: string | null; phone: string | null }[];
};

type DraftRow = {
  category_id: string;
  category_name: string;
  expense_type: "fixed" | "quantity";
  unit_name: string | null;
  team_id: string;
  assigned_to_name: string;
  quantity: string;
  unit_rate: string;
  amount: string;
  payment_mode: string;
  payment_status: "paid" | "pending";
  notes: string;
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
  const [pending, start] = useTransition();
  const [reopenOpen, setReopenOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const isClosed = Boolean(closure?.is_closed);

  const [formTab, setFormTab] = useState<"all" | "other">("all");
  const [paymentDate, setPaymentDate] = useState<string>(
    expenses[0]?.payment_date ?? booking.event_date.slice(0, 10)
  );

  // Build one consolidated draft row per active category + always include Other Expenses row
  const effectiveCategories: FnCategoryOption[] = categories.some((c) => /other/i.test(c.name))
    ? categories
    : [
        ...categories,
        { id: "__other__", name: "Other Expenses", expense_type: "fixed", unit_name: null, default_rate: null },
      ];

  const [rows, setRows] = useState<DraftRow[]>(() =>
    effectiveCategories.map((cat) => {
      const matched = expenses.filter(
        (e) =>
          (cat.id !== "__other__" && e.category_id === cat.id) ||
          e.category_name.toLowerCase() === cat.name.toLowerCase()
      );
      const first = matched[0];
      const totalAmt = matched.reduce((s, e) => s + Number(e.amount || 0), 0);
      const totalQty = matched.reduce((s, e) => s + Number(e.quantity || 0), 0);
      const rate = first?.unit_rate ?? cat.default_rate ?? (cat.expense_type === "quantity" ? 50 : 0);

      return {
        category_id: cat.id,
        category_name: cat.name,
        expense_type: cat.expense_type,
        unit_name: cat.unit_name,
        team_id: first?.team_id ?? "",
        assigned_to_name: first?.assigned_to_name ?? "",
        quantity: totalQty > 0 ? String(totalQty) : "",
        unit_rate: rate > 0 ? String(rate) : "",
        amount: totalAmt > 0 ? String(totalAmt) : "",
        payment_mode: first?.payment_mode ?? "cash",
        payment_status: first?.payment_status ?? "paid",
        notes: first?.notes ?? first?.description ?? "",
      };
    })
  );

  function updateRow(idx: number, patch: Partial<DraftRow>) {
    setSavedMsg(null);
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        const next = { ...r, ...patch };
        if (next.expense_type === "quantity") {
          const q = Number(next.quantity || 0);
          const rate = Number(next.unit_rate || 0);
          next.amount = q > 0 ? String(Number((q * rate).toFixed(2))) : "";
        }
        return next;
      })
    );
  }

  function handleTeamSelect(idx: number, teamId: string) {
    const t = teams.find((x) => x.id === teamId);
    updateRow(idx, {
      team_id: teamId,
      ...(t?.team_head ? { assigned_to_name: t.team_head } : {}),
    });
  }

  const summary = useMemo(() => {
    const activeLines = rows
      .map((r) => {
        const amt =
          r.expense_type === "quantity"
            ? Number(r.quantity || 0) * Number(r.unit_rate || 0)
            : Number(r.amount || 0);
        return { ...r, computedAmount: Number(amt.toFixed(2)) };
      })
      .filter((r) => r.computedAmount > 0);

    const total = activeLines.reduce((s, r) => s + r.computedAmount, 0);
    const paid = activeLines.filter((r) => r.payment_status === "paid").reduce((s, r) => s + r.computedAmount, 0);
    const pendingAmt = Math.max(total - paid, 0);
    return { activeLines, total, paid, pending: pendingAmt };
  }, [rows]);

  function handleSaveConsolidated(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setSavedMsg(null);

    const items: ConsolidatedExpenseItemInput[] = rows.map((r) => {
      const team = teams.find((t) => t.id === r.team_id);
      return {
        category_id: r.category_id === "__other__" ? "" : r.category_id,
        category_name: r.category_name,
        expense_type: r.expense_type,
        team_id: r.team_id || null,
        team_name_snapshot: team?.name ?? null,
        assigned_to_name: r.assigned_to_name || null,
        quantity: r.expense_type === "quantity" ? Number(r.quantity || 0) : null,
        unit_name: r.unit_name,
        unit_rate: r.expense_type === "quantity" ? Number(r.unit_rate || 0) : null,
        amount: r.expense_type === "quantity" ? Number(r.quantity || 0) * Number(r.unit_rate || 0) : Number(r.amount || 0),
        payment_mode: r.payment_mode || "cash",
        payment_status: r.payment_status,
        notes: r.notes || null,
      };
    });

    start(async () => {
      const res = await saveConsolidatedFunctionExpenses({
        booking_id: booking.id,
        payment_date: paymentDate,
        items,
      });
      if (!res.ok) {
        setErr(res.error ?? "Failed to save consolidated function expenses.");
        return;
      }
      setSavedMsg("Consolidated function expense statement saved and synchronized.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Event Header */}
      <section className="rounded-xl border border-champagne/60 bg-white/95 p-5 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Booking ID</p>
            <p className="mt-0.5 font-semibold text-plum">SMS{String(booking.booking_no).padStart(3, "0")}</p>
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
            <p className="money mt-0.5 text-lg font-bold text-plum">{inr(summary.total)}</p>
          </div>
        </div>
      </section>

      {/* ONE CONSOLIDATED FUNCTION EXPENSE FORM */}
      <form onSubmit={handleSaveConsolidated} className="space-y-6">
        <section className="overflow-hidden rounded-xl border border-champagne/70 bg-white/95 shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-champagne/40 bg-[#302039] px-5 py-4 text-white">
            <div>
              <h3 className="font-heading text-base font-semibold">
                Consolidated Function Expense Form — SMS{String(booking.booking_no).padStart(3, "0")}
              </h3>
              <p className="text-xs text-champagne">
                Fill only the categories used for this event. Unused categories remain blank (₹0) and save together in one submission.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5">
                <span className="text-white/80">Date:</span>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  disabled={isClosed}
                  className="rounded-lg border border-champagne/40 bg-white/10 px-2.5 py-1.5 text-white"
                />
              </label>
            </div>
          </header>

          {err && <div className="m-4 rounded-lg bg-danger/10 p-3 text-xs text-danger">{err}</div>}
          {savedMsg && (
            <div className="m-4 flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              {savedMsg}
            </div>
          )}

          <div className="flex flex-wrap gap-2 border-b border-champagne/30 bg-ivory/60 px-5 py-2.5">
            <button
              type="button"
              onClick={() => setFormTab("all")}
              className={formTab === "all" ? btn.royal : btn.secondary}
            >
              All Categories
            </button>
            <button
              type="button"
              onClick={() => setFormTab("other")}
              className={formTab === "other" ? btn.royal : btn.secondary}
            >
              Other Expenses
            </button>
          </div>

          <div className="divide-y divide-champagne/30">
            {rows
              .map((row, idx) => ({ row, idx }))
              .filter(({ row }) => (formTab === "other" ? /other/i.test(row.category_name) : true))
              .map(({ row, idx }) => {
              const catTeams = teams.filter(
                (t) =>
                  t.category_id === row.category_id ||
                  (/cleaning/i.test(row.category_name) && /cleaning/i.test(t.name))
              );
              const selectedTeam = catTeams.find((t) => t.id === row.team_id);

              return (
                <div key={row.category_id} className="grid gap-3 p-4 hover:bg-ivory/40 lg:grid-cols-12 lg:items-center">
                  {/* Category Name */}
                  <div className="lg:col-span-3">
                    <p className="font-semibold text-plum">{row.category_name}</p>
                    {row.expense_type === "quantity" && (
                      <p className="text-[11px] text-muted">
                        Quantity × Rate ({row.unit_name || "Unit"})
                      </p>
                    )}
                    {selectedTeam?.members && selectedTeam.members.length > 0 && (
                      <p className="mt-1 text-[11px] text-royal">
                        Members: {selectedTeam.members.map((m) => m.name).join(", ")}
                      </p>
                    )}
                  </div>

                  {/* Team & Responsible Person / Name */}
                  <div className="grid gap-2 sm:grid-cols-2 lg:col-span-3">
                    {catTeams.length > 0 && (
                      <select
                        value={row.team_id}
                        disabled={isClosed}
                        onChange={(e) => handleTeamSelect(idx, e.target.value)}
                        className={`${inputCls} text-xs`}
                      >
                        <option value="">Select Team…</option>
                        {catTeams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}{t.team_head ? ` (Head: ${t.team_head})` : ""}
                          </option>
                        ))}
                      </select>
                    )}
                    <input
                      type="text"
                      disabled={isClosed}
                      value={row.assigned_to_name}
                      onChange={(e) => updateRow(idx, { assigned_to_name: e.target.value })}
                      placeholder={
                        catTeams.length > 0
                          ? "Team head / lead name"
                          : row.expense_type === "quantity"
                            ? "Handled by (optional)"
                            : "Responsible person / name"
                      }
                      className={`${inputCls} text-xs ${catTeams.length > 0 ? "" : "sm:col-span-2"}`}
                    />
                  </div>

                  {/* Quantity / Rate or Fixed Amount */}
                  <div className="lg:col-span-3">
                    {row.expense_type === "quantity" ? (
                      <div className="grid grid-cols-3 gap-1.5">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          disabled={isClosed}
                          value={row.quantity}
                          onChange={(e) => updateRow(idx, { quantity: e.target.value })}
                          placeholder={`Qty (${row.unit_name || "Bag"})`}
                          className={`${inputCls} text-xs`}
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          disabled={isClosed}
                          value={row.unit_rate}
                          onChange={(e) => updateRow(idx, { unit_rate: e.target.value })}
                          placeholder="Rate ₹"
                          className={`${inputCls} text-xs`}
                        />
                        <div className="flex items-center justify-end rounded-lg border border-champagne/60 bg-ivory px-2 text-xs font-bold text-plum">
                          {inr(Number(row.quantity || 0) * Number(row.unit_rate || 0))}
                        </div>
                      </div>
                    ) : (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={isClosed}
                        value={row.amount}
                        onChange={(e) => updateRow(idx, { amount: e.target.value })}
                        placeholder="Amount ₹ (0 if unused)"
                        className={`${inputCls} text-xs font-semibold`}
                      />
                    )}
                  </div>

                  {/* Payment Method, Status & Notes */}
                  <div className="grid grid-cols-3 gap-1.5 lg:col-span-3">
                    <select
                      value={row.payment_mode}
                      disabled={isClosed}
                      aria-label={`${row.category_name} Payment Method`}
                      onChange={(e) => updateRow(idx, { payment_mode: e.target.value })}
                      className={`${inputCls} text-xs`}
                    >
                      {PAYMENT_MODES.filter(([v]) => v !== "other").map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                    <select
                      value={row.payment_status}
                      disabled={isClosed}
                      onChange={(e) => updateRow(idx, { payment_status: e.target.value as "paid" | "pending" })}
                      className={`${inputCls} text-xs`}
                    >
                      <option value="paid">Paid</option>
                      <option value="pending">Pending</option>
                    </select>
                    <input
                      type="text"
                      disabled={isClosed}
                      value={row.notes}
                      onChange={(e) => updateRow(idx, { notes: e.target.value })}
                      placeholder="Notes"
                      className={`${inputCls} text-xs`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-champagne/50 bg-ivory/80 px-5 py-4">
            <div className="flex flex-wrap gap-5 text-sm">
              <span>
                Total Function Expenses: <b className="money text-base text-plum">{inr(summary.total)}</b>
              </span>
              <span>
                Amount Paid: <b className="money text-emerald-700">{inr(summary.paid)}</b>
              </span>
              <span>
                Amount Pending: <b className="money text-amber-800">{inr(summary.pending)}</b>
              </span>
            </div>
            {!isClosed && (
              <button type="submit" disabled={pending} className={btn.primary}>
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Consolidated Statement
              </button>
            )}
          </footer>
        </section>
      </form>

      {/* Consolidated Expense Summary Table */}
      <section className="overflow-hidden rounded-xl border border-champagne/60 bg-white/95 shadow-sm">
        <header className="border-b border-champagne/40 px-5 py-3.5">
          <h3 className="font-heading text-base font-semibold text-plum">Consolidated Expense Summary</h3>
        </header>
        {!summary.activeLines.length ? (
          <p className="p-6 text-center text-sm text-muted">
            No expenses entered yet for this booking. Enter amounts above and click Save Consolidated Statement.
          </p>
        ) : (
          <div className={tableCls.wrap}>
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Expense Category</th>
                  <th className={tableCls.th}>Team / Responsible</th>
                  <th className={tableCls.th}>Status</th>
                  <th className={`${tableCls.th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {summary.activeLines.map((line) => (
                  <tr key={line.category_id} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-plum`}>
                      {line.category_name}
                      {line.expense_type === "quantity" && (
                        <span className="ml-1.5 text-xs text-muted">
                          ({line.quantity} × {inr(Number(line.unit_rate || 0))})
                        </span>
                      )}
                    </td>
                    <td className={tableCls.td}>{line.assigned_to_name || "—"}</td>
                    <td className={`${tableCls.td} capitalize`}>{line.payment_status}</td>
                    <td className={`${tableCls.td} money text-right font-semibold text-plum`}>
                      {inr(line.computedAmount)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-ivory font-bold text-plum">
                  <td colSpan={3} className={tableCls.td}>
                    Total Function Expenses
                  </td>
                  <td className={`${tableCls.td} money text-right text-base`}>{inr(summary.total)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Function Statement Lock / Close (No Operating Cost / Surplus) */}
      <section className="rounded-xl border border-champagne bg-white/95 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-heading text-lg font-semibold text-plum">Function Expense Statement Lock</h3>
            <p className="text-xs text-muted">
              Locking prevents accidental edits; any Admin reopening is recorded in the audit log.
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
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
          <div className="flex flex-col rounded-lg bg-ivory p-3">
            <dt className="h-5 text-[11px] uppercase text-muted">Final Booking Value</dt>
            <dd className="money mt-1.5 text-lg font-bold leading-none tabular-nums text-plum">{inr(booking.final_amount)}</dd>
          </div>
          <div className="flex flex-col rounded-lg bg-ivory p-3">
            <dt className="h-5 text-[11px] uppercase text-muted">Customer Received</dt>
            <dd className="money mt-1.5 text-lg font-bold leading-none tabular-nums text-emerald-800">{inr(financials.received)}</dd>
          </div>
          <div className="flex flex-col rounded-lg bg-ivory p-3">
            <dt className="h-5 text-[11px] uppercase text-muted">Customer Pending</dt>
            <dd
              className="money mt-1.5 text-lg font-bold leading-none tabular-nums"
              style={{ color: financials.pendingBalance > 0 ? "#DC2626" : "#16834A" }}
            >
              {inr(financials.pendingBalance)}
            </dd>
          </div>
          <div className="flex flex-col rounded-lg border border-champagne bg-[#302039] p-3 text-white">
            <dt className="h-5 text-[11px] uppercase text-champagne">Total Function Expenses</dt>
            <dd className="money mt-1.5 text-lg font-bold leading-none tabular-nums">{inr(summary.total)}</dd>
          </div>
        </dl>
      </section>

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
              <button type="button" onClick={() => setReopenOpen(false)} className={btn.secondary}>
                Cancel
              </button>
              <button className={btn.royal}>Confirm Reopen</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
