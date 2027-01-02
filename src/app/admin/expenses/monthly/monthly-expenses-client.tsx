"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Trash2, X, FileText, CheckCircle2, Clock } from "lucide-react";
import { Card, EmptyState, Metric, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { PaymentMethodTabs } from "@/components/payment-method-tabs";
import { PAYMENT_MODES, paymentModeLabel } from "@/lib/constants";
import { deleteMonthlyExpense, saveMonthlyExpense } from "../actions";

export interface MonthlyExpenseRow {
  id: string;
  category_id: string | null;
  category_name: string;
  payee_name: string;
  month: number;
  year: number;
  amount: number;
  payment_date: string | null;
  payment_mode: string;
  payment_status: "paid" | "pending";
  billing_period: string | null;
  bill_number: string | null;
  due_date: string | null;
  notes: string | null;
  proof_path: string | null;
  proof_url?: string | null;
}

export interface CategoryOption {
  id: string;
  name: string;
  scope: string;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function MonthlyExpensesClient({
  initialRows,
  categories,
  selectedMonth,
  selectedYear,
}: {
  initialRows: MonthlyExpenseRow[];
  categories: CategoryOption[];
  selectedMonth: number;
  selectedYear: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"all" | "other">("all");
  const [filterMonth, setFilterMonth] = useState<string>(selectedMonth ? String(selectedMonth) : "all");
  const [filterYear, setFilterYear] = useState<string>(selectedYear ? String(selectedYear) : "all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterMode, setFilterMode] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MonthlyExpenseRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MonthlyExpenseRow | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedCatId, setSelectedCatId] = useState<string>(categories[0]?.id ?? "__other__");
  const [selectedCatName, setSelectedCatName] = useState<string>(categories[0]?.name ?? "Other Expenses");

  const isUtilityCategory = useMemo(
    () => /electricity|utility|water|gas|bill/i.test(selectedCatName),
    [selectedCatName]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialRows.filter((r) => {
      if (activeTab === "other" && !/other/i.test(r.category_name)) return false;
      if (filterMonth !== "all" && r.month !== Number(filterMonth)) return false;
      if (filterYear !== "all" && r.year !== Number(filterYear)) return false;
      if (filterStatus !== "all" && r.payment_status !== filterStatus) return false;
      if (filterMode !== "all" && r.payment_mode !== filterMode) return false;
      const d = r.payment_date || `${r.year}-${String(r.month).padStart(2, "0")}-01`;
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      if (q) {
        const hay = `${r.category_name} ${r.payee_name} ${r.bill_number ?? ""} ${r.notes ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialRows, activeTab, filterMonth, filterYear, filterStatus, filterMode, dateFrom, dateTo, search]);

  const metrics = useMemo(() => {
    let total = 0;
    let salaries = 0;
    let utilities = 0;
    let paid = 0;
    let pending = 0;

    for (const r of filteredRows) {
      const amt = Number(r.amount || 0);
      total += amt;
      if (/salary|janu/i.test(r.category_name)) salaries += amt;
      if (/electricity|utility|water|gas|bill/i.test(r.category_name)) utilities += amt;
      if (r.payment_status === "paid") paid += amt;
      else pending += amt;
    }
    return { total, salaries, utilities, paid, pending };
  }, [filteredRows]);

  const yearsList = useMemo(() => {
    const ys = new Set<number>([new Date().getFullYear(), new Date().getFullYear() - 1, new Date().getFullYear() + 1]);
    for (const r of initialRows) ys.add(r.year);
    return Array.from(ys).sort((a, b) => b - a);
  }, [initialRows]);

  function openAddModal(forceOther = false) {
    setEditing(null);
    setErrorMsg(null);
    if (forceOther || activeTab === "other") {
      setSelectedCatId("__other__");
      setSelectedCatName("Other Expenses");
    } else {
      const firstCat = categories[0];
      setSelectedCatId(firstCat?.id ?? "__other__");
      setSelectedCatName(firstCat?.name ?? "Other Expenses");
    }
    setModalOpen(true);
  }

  function openEditModal(row: MonthlyExpenseRow) {
    setEditing(row);
    setErrorMsg(null);
    setSelectedCatId(row.category_id ?? "__other__");
    setSelectedCatName(row.category_name);
    setModalOpen(true);
  }

  function handleCategoryChange(catId: string) {
    setSelectedCatId(catId);
    if (catId === "__other__") {
      setSelectedCatName("Other Expenses");
      return;
    }
    const found = categories.find((c) => c.id === catId);
    setSelectedCatName(found?.name ?? "Other Expenses");
  }

  function handleSubmit(formData: FormData) {
    setErrorMsg(null);
    if (editing) formData.set("id", editing.id);
    formData.set("category_id", selectedCatId === "__other__" ? "" : selectedCatId);
    formData.set("category_name", selectedCatName);

    startTransition(async () => {
      try {
        await saveMonthlyExpense(formData);
        setModalOpen(false);
        setEditing(null);
        router.refresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to save monthly expense.");
      }
    });
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    startTransition(async () => {
      try {
        await deleteMonthlyExpense(id);
        setDeleteTarget(null);
        router.refresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to delete expense.");
        setDeleteTarget(null);
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* 5 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Metric label="Total Monthly Expenses" value={inr(metrics.total)} hint={`${filteredRows.length} records`} />
        <Metric label="Total Salaries" value={inr(metrics.salaries)} hint="Staff & payroll" />
        <Metric label="Total Utility Expenses" value={inr(metrics.utilities)} hint="Electricity & bills" />
        <Metric label="Total Paid" value={inr(metrics.paid)} hint="Settled entries" />
        <Metric label="Total Pending" value={inr(metrics.pending)} hint="Awaiting payment" />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("all")}
          className={activeTab === "all" ? btn.royal : btn.secondary}
        >
          All Monthly Expenses
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("other")}
          className={activeTab === "other" ? btn.royal : btn.secondary}
        >
          Other Expenses
        </button>
      </div>

      {/* Filters & Add Action */}
      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#50365F]">Month</label>
              <select
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className={`${inputCls} w-36`}
              >
                <option value="all">All Months</option>
                {MONTHS.map((m, idx) => (
                  <option key={m} value={String(idx + 1)}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#50365F]">Year</label>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className={`${inputCls} w-28`}
              >
                <option value="all">All Years</option>
                {yearsList.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#50365F]">Status</label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className={`${inputCls} w-32`}
              >
                <option value="all">All Status</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#50365F]">Payment Method</label>
              <select
                value={filterMode}
                onChange={(e) => setFilterMode(e.target.value)}
                className={`${inputCls} w-36`}
              >
                <option value="all">All Methods</option>
                {PAYMENT_MODES.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#50365F]">From Date</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className={`${inputCls} w-auto`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#50365F]">To Date</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className={`${inputCls} w-auto`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#50365F]">Search</label>
              <input
                type="text"
                placeholder="Payee, category, bill no..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputCls} w-52`}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => openAddModal(true)} className={btn.secondary}>
              <Plus className="h-4 w-4" />
              Add Other Expense
            </button>
            <button type="button" onClick={() => openAddModal(false)} className={btn.primary}>
              <Plus className="h-4 w-4" />
              Add Monthly Expense
            </button>
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden p-0">
        {filteredRows.length === 0 ? (
          <EmptyState
            title="No monthly expenses found"
            hint="Adjust the month/year filters or click Add Monthly Expense to record one."
          />
        ) : (
          <div className={tableCls.wrap}>
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Category</th>
                  <th className={tableCls.th}>Employee / Payee</th>
                  <th className={tableCls.th}>Period</th>
                  <th className={tableCls.th}>Bill Details</th>
                  <th className={tableCls.th}>Amount</th>
                  <th className={tableCls.th}>Payment Date</th>
                  <th className={tableCls.th}>Mode</th>
                  <th className={tableCls.th}>Status</th>
                  <th className={tableCls.th}>Proof</th>
                  <th className={`${tableCls.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {filteredRows.map((row) => (
                  <tr key={row.id} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-[#302039]`}>{row.category_name}</td>
                    <td className={tableCls.td}>{row.payee_name}</td>
                    <td className={tableCls.td}>
                      {MONTHS[(row.month || 1) - 1]} {row.year}
                    </td>
                    <td className={`${tableCls.td} text-xs text-[#50365F]`}>
                      {row.bill_number || row.billing_period || row.due_date ? (
                        <div className="space-y-0.5">
                          {row.bill_number && <div>Bill #: {row.bill_number}</div>}
                          {row.billing_period && <div>Period: {row.billing_period}</div>}
                          {row.due_date && <div>Due: {fmtDate(row.due_date)}</div>}
                        </div>
                      ) : (
                        <span className="text-neutral-400">—</span>
                      )}
                    </td>
                    <td className={`${tableCls.td} font-semibold text-[#302039]`}>{inr(row.amount)}</td>
                    <td className={tableCls.td}>{row.payment_date ? fmtDate(row.payment_date) : "—"}</td>
                    <td className={tableCls.td}>
                    <span className="rounded bg-plum/10 px-2 py-0.5 text-xs font-medium text-plum">
                      {paymentModeLabel(row.payment_mode)}
                    </span>
                  </td>
                    <td className={tableCls.td}>
                      {row.payment_status === "paid" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                          <CheckCircle2 className="h-3 w-3" /> Paid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                          <Clock className="h-3 w-3" /> Pending
                        </span>
                      )}
                    </td>
                    <td className={tableCls.td}>
                      {row.proof_url ? (
                        <a
                          href={row.proof_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#50365F] underline hover:text-[#302039]"
                        >
                          <FileText className="h-3.5 w-3.5" /> View
                        </a>
                      ) : (
                        <span className="text-xs text-neutral-400">—</span>
                      )}
                    </td>
                    <td className={`${tableCls.td} text-right`}>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          className="rounded-lg border border-[#E9E2ED] p-1.5 text-[#50365F] hover:bg-[#F7F4EF]"
                          title="Edit Expense"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(row)}
                          className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                          title="Delete Expense"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302039]/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#D6B875]/40 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E9E2ED] pb-3">
              <h3 className="text-lg font-semibold text-[#302039]">
                {editing ? "Edit Monthly Expense" : "Add Monthly Expense"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {errorMsg}
              </div>
            )}

            <form action={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#302039]">Expense Category *</label>
                  <select
                    value={selectedCatId}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className={inputCls}
                    required
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    {!categories.some((c) => /other/i.test(c.name)) && (
                      <option value="__other__">Other Expenses</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#302039]">Employee / Payee Name *</label>
                  <input
                    name="payee_name"
                    type="text"
                    required
                    defaultValue={editing?.payee_name ?? ""}
                    placeholder="e.g. Manager, TNEB, Janu"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#302039]">Month *</label>
                  <select
                    name="month"
                    defaultValue={editing?.month ?? (filterMonth !== "all" ? Number(filterMonth) : new Date().getMonth() + 1)}
                    className={inputCls}
                    required
                  >
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#302039]">Year *</label>
                  <input
                    name="year"
                    type="number"
                    min={2020}
                    max={2100}
                    required
                    defaultValue={editing?.year ?? (filterYear !== "all" ? Number(filterYear) : new Date().getFullYear())}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#302039]">Amount (₹) *</label>
                  <input
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    defaultValue={editing?.amount ?? ""}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#302039]">Payment Status *</label>
                  <select
                    name="payment_status"
                    defaultValue={editing?.payment_status ?? "paid"}
                    className={inputCls}
                    required
                  >
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <PaymentMethodTabs
                    name="payment_mode"
                    defaultValue={editing?.payment_mode ?? "cash"}
                    label="Payment Method"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#302039]">Payment Date</label>
                  <input
                    name="payment_date"
                    type="date"
                    defaultValue={editing?.payment_date ?? new Date().toISOString().slice(0, 10)}
                    className={inputCls}
                  />
                </div>
              </div>

              {isUtilityCategory && (
                <div className="rounded-xl border border-[#D6B875]/40 bg-[#F7F4EF] p-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#50365F]">
                    Electricity / Utility Bill Details
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#302039]">Billing Period</label>
                      <input
                        name="billing_period"
                        type="text"
                        placeholder="e.g. Nov–Dec 2026"
                        defaultValue={editing?.billing_period ?? ""}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#302039]">Bill Number</label>
                      <input
                        name="bill_number"
                        type="text"
                        placeholder="EB-12345"
                        defaultValue={editing?.bill_number ?? ""}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#302039]">Due Date</label>
                      <input
                        name="due_date"
                        type="date"
                        defaultValue={editing?.due_date ?? ""}
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Notes</label>
                <textarea
                  name="notes"
                  rows={2}
                  defaultValue={editing?.notes ?? ""}
                  placeholder="Optional remarks..."
                  className={inputCls}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">
                  Receipt / Bill Upload (optional)
                </label>
                <input
                  name="proof"
                  type="file"
                  accept="image/*,.pdf"
                  className="block w-full text-xs text-[#50365F] file:mr-3 file:rounded-lg file:border-0 file:bg-[#E9E2ED] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#302039] hover:file:bg-[#D6B875]/30"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E9E2ED] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className={btn.secondary}
                  disabled={isPending}
                >
                  Cancel
                </button>
                <button type="submit" className={btn.primary} disabled={isPending}>
                  {isPending ? "Saving..." : editing ? "Update Expense" : "Save Monthly Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302039]/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-semibold text-[#302039]">Delete Monthly Expense?</h3>
            <p className="mt-2 text-sm text-[#50365F]">
              Are you sure you want to remove{" "}
              <span className="font-semibold text-[#302039]">
                {deleteTarget.category_name} — {deleteTarget.payee_name} ({inr(deleteTarget.amount)})
              </span>
              ? The action will be recorded in the audit log.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className={btn.secondary}
                disabled={isPending}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isPending ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
