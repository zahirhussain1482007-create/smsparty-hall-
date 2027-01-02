"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  UserCheck,
  UserX,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Card, EmptyState, Metric, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { PaymentMethodTabs } from "@/components/payment-method-tabs";
import { PAYMENT_MODES, paymentModeLabel } from "@/lib/constants";
import {
  generateSalariesAction,
  markSalaryPaid,
  removeOrDeactivateEmployee,
  saveRecurringEmployee,
} from "../actions";

export interface RecurringEmployee {
  id: string;
  name: string;
  role_title: string;
  department: string | null;
  phone: string | null;
  monthly_salary: number;
  salary_due_day: number;
  payment_mode_preference: string;
  joining_date: string;
  is_active: boolean;
  record_count: number;
}

export interface RecurringSalaryRecord {
  id: string;
  employee_id: string;
  month: number;
  year: number;
  amount: number;
  due_date: string | null;
  payment_date: string | null;
  payment_mode: string;
  payment_status: "paid" | "pending";
  transaction_reference: string | null;
  notes: string | null;
  employees: {
    name: string;
    role_title: string;
    department: string | null;
  } | null;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function SalariesClient({
  employees,
  records,
  initialMonth,
  initialYear,
}: {
  employees: RecurringEmployee[];
  records: RecurringSalaryRecord[];
  initialMonth: number;
  initialYear: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [tab, setTab] = useState<"dashboard" | "employees" | "yearly" | "history">("dashboard");
  const [filterMonth, setFilterMonth] = useState<number>(initialMonth);
  const [filterYear, setFilterYear] = useState<number>(initialYear);
  const [filterEmpId, setFilterEmpId] = useState<string>("all");
  const [nameQuery, setNameQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "pending">("all");
  const [modeFilter, setModeFilter] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Modals
  const [payModal, setPayModal] = useState<RecurringSalaryRecord | null>(null);
  const [receiptModal, setReceiptModal] = useState<RecurringSalaryRecord | null>(null);
  const [empModal, setEmpModal] = useState<{ open: boolean; editing: RecurringEmployee | null }>({
    open: false,
    editing: null,
  });
  const [empSalaryDraft, setEmpSalaryDraft] = useState<string>("");
  const [confirmRemoveEmp, setConfirmRemoveEmp] = useState<RecurringEmployee | null>(null);

  const yearsList = useMemo(() => {
    const ys = new Set<number>([initialYear, initialYear - 1, initialYear + 1]);
    for (const r of records) ys.add(r.year);
    return Array.from(ys).sort((a, b) => b - a);
  }, [records, initialYear]);

  const monthRecords = useMemo(
    () =>
      records.filter((r) => {
        if (r.month !== filterMonth || r.year !== filterYear) return false;
        if (nameQuery.trim()) {
          const q = nameQuery.trim().toLowerCase();
          if (!(r.employees?.name ?? "").toLowerCase().includes(q) && !(r.employees?.role_title ?? "").toLowerCase().includes(q)) return false;
        }
        if (dateFilter && r.due_date !== dateFilter && r.payment_date !== dateFilter) return false;
        if (statusFilter !== "all" && r.payment_status !== statusFilter) return false;
        if (modeFilter && r.payment_mode !== modeFilter) return false;
        return true;
      }),
    [records, filterMonth, filterYear, nameQuery, dateFilter, statusFilter, modeFilter]
  );

  const activeEmployees = useMemo(() => employees.filter((e) => e.is_active), [employees]);

  const summary = useMemo(() => {
    const commitment = monthRecords.reduce((s, r) => s + Number(r.amount || 0), 0);
    const paid = monthRecords
      .filter((r) => r.payment_status === "paid")
      .reduce((s, r) => s + Number(r.amount || 0), 0);
    const pending = monthRecords
      .filter((r) => r.payment_status === "pending")
      .reduce((s, r) => s + Number(r.amount || 0), 0);

    const pendingDates = monthRecords
      .filter((r) => r.payment_status === "pending" && r.due_date)
      .map((r) => r.due_date as string)
      .sort();

    const nextDue = pendingDates[0]
      ? fmtDate(pendingDates[0])
      : activeEmployees.length
        ? `${ordinal(Math.min(...activeEmployees.map((e) => e.salary_due_day || 5)))} of next month`
        : "—";

    return {
      commitment,
      paid,
      pending,
      activeCount: activeEmployees.length,
      nextDue,
    };
  }, [monthRecords, activeEmployees]);

  const yearlySummary = useMemo(() => {
    const byMonth = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const rows = records.filter((r) => r.year === filterYear && r.month === m);
      const total = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
      const paid = rows.filter((r) => r.payment_status === "paid").reduce((s, r) => s + Number(r.amount || 0), 0);
      const pending = rows.filter((r) => r.payment_status === "pending").reduce((s, r) => s + Number(r.amount || 0), 0);
      return { month: m, label: MONTHS[idx], count: rows.length, total, paid, pending };
    });
    return byMonth;
  }, [records, filterYear]);

  const historyRecords = useMemo(() => {
    return records.filter((r) => {
      if (filterEmpId !== "all" && r.employee_id !== filterEmpId) return false;
      if (r.year !== filterYear) return false;
      return true;
    });
  }, [records, filterEmpId, filterYear]);

  function openAddEmp() {
    setErrorMsg(null);
    setEmpSalaryDraft("");
    setEmpModal({ open: true, editing: null });
  }

  function openEditEmp(emp: RecurringEmployee) {
    setErrorMsg(null);
    setEmpSalaryDraft(String(emp.monthly_salary));
    setEmpModal({ open: true, editing: emp });
  }

  function handleSaveEmp(formData: FormData) {
    setErrorMsg(null);
    setInfoMsg(null);
    if (empModal.editing) formData.set("id", empModal.editing.id);
    startTransition(async () => {
      const res = await saveRecurringEmployee(formData);
      if (!res.ok) {
        setErrorMsg(res.error ?? "Failed to save employee.");
        return;
      }
      setEmpModal({ open: false, editing: null });
      setInfoMsg("Employee configuration saved and salary records synchronized.");
      router.refresh();
    });
  }

  function handleRemoveEmp() {
    if (!confirmRemoveEmp) return;
    const id = confirmRemoveEmp.id;
    startTransition(async () => {
      const res = await removeOrDeactivateEmployee(id);
      setConfirmRemoveEmp(null);
      if (!res.ok) {
        setErrorMsg(res.error ?? "Failed to update employee.");
        return;
      }
      setInfoMsg(
        res.mode === "deactivated"
          ? "Employee has salary history and was deactivated (historical records preserved)."
          : "Employee permanently deleted."
      );
      router.refresh();
    });
  }

  function handleMarkPaid(formData: FormData) {
    if (!payModal) return;
    setErrorMsg(null);
    formData.set("record_id", payModal.id);
    startTransition(async () => {
      const res = await markSalaryPaid(formData);
      if (!res.ok) {
        setErrorMsg(res.error ?? "Failed to mark salary as paid.");
        return;
      }
      setPayModal(null);
      setInfoMsg("Salary marked as Paid and receipt generated.");
      router.refresh();
    });
  }

  function handleGenerateMonth() {
    setErrorMsg(null);
    setInfoMsg(null);
    startTransition(async () => {
      const res = await generateSalariesAction(filterMonth, filterYear);
      if (!res.ok) {
        setErrorMsg(res.error ?? "Failed to generate salaries.");
        return;
      }
      setInfoMsg(`Salary dues synced for ${MONTHS[filterMonth - 1]} ${filterYear}.`);
      router.refresh();
    });
  }

  const salaryChanged =
    Boolean(empModal.editing) &&
    Number(empSalaryDraft || 0) !== Number(empModal.editing?.monthly_salary ?? 0);

  return (
    <div className="space-y-6">
      {/* 5 Top Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Metric
          label="Monthly Commitment"
          value={inr(summary.commitment)}
          hint={`${MONTHS[filterMonth - 1]} ${filterYear}`}
        />
        <Metric label="Salary Paid This Month" value={inr(summary.paid)} hint="Settled salaries" />
        <Metric label="Salary Pending" value={inr(summary.pending)} hint="Awaiting payout" />
        <Metric label="Active Employees" value={summary.activeCount} hint={`${employees.length} total on roster`} />
        <Metric label="Next Salary Due Date" value={summary.nextDue} hint="Configured schedule" />
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {errorMsg}
        </div>
      )}
      {infoMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {infoMsg}
        </div>
      )}

      {/* Navigation Tabs & Month/Year Filter */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab("dashboard")}
              className={tab === "dashboard" ? btn.royal : btn.secondary}
            >
              <Wallet className="h-4 w-4" /> Monthly Salary Dashboard
            </button>
            <button
              type="button"
              onClick={() => setTab("employees")}
              className={tab === "employees" ? btn.royal : btn.secondary}
            >
              <Users className="h-4 w-4" /> Employee Setup ({employees.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("yearly")}
              className={tab === "yearly" ? btn.royal : btn.secondary}
            >
              <Calendar className="h-4 w-4" /> Yearly Report
            </button>
            <button
              type="button"
              onClick={() => setTab("history")}
              className={tab === "history" ? btn.royal : btn.secondary}
            >
              <Clock className="h-4 w-4" /> Payment History
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tab === "dashboard" && (
              <>
                <input
                  type="text"
                  value={nameQuery}
                  onChange={(e) => setNameQuery(e.target.value)}
                  placeholder="Search employee name..."
                  aria-label="Search employee name"
                  className={`${inputCls} w-44`}
                />
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  aria-label="Filter by date"
                  className={`${inputCls} w-auto`}
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "all" | "paid" | "pending")}
                  aria-label="Filter by status"
                  className={`${inputCls} w-auto`}
                >
                  <option value="all">All Status</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                </select>
                <select
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value)}
                  aria-label="Filter by payment method"
                  className={`${inputCls} w-auto`}
                >
                  <option value="">All Methods</option>
                  {PAYMENT_MODES.map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
                <select
                  value={filterMonth}
                  onChange={(e) => setFilterMonth(Number(e.target.value))}
                  className={`${inputCls} w-32`}
                >
                  {MONTHS.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </>
            )}
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(Number(e.target.value))}
              className={`${inputCls} w-28`}
            >
              {yearsList.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            {tab === "dashboard" && (
              <button
                type="button"
                onClick={handleGenerateMonth}
                disabled={isPending}
                className={btn.secondary}
                title="Sync active employees into this month"
              >
                <RefreshCw className={`h-4 w-4 ${isPending ? "animate-spin" : ""}`} />
                Sync Month
              </button>
            )}
            <button type="button" onClick={openAddEmp} className={btn.primary}>
              <Plus className="h-4 w-4" /> Add Employee
            </button>
          </div>
        </div>
      </Card>

      {/* TAB 1: MONTHLY SALARY DASHBOARD */}
      {tab === "dashboard" && (
        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-champagne/40 px-5 py-3.5">
            <div>
              <h2 className="text-base font-semibold text-plum">
                {MONTHS[filterMonth - 1]} {filterYear} — Salary Dues
              </h2>
              <p className="text-xs text-muted">
                Generated automatically for active employees based on configured due dates.
              </p>
            </div>
          </div>

          {monthRecords.length === 0 ? (
            <EmptyState
              title={`No salary records for ${MONTHS[filterMonth - 1]} ${filterYear}`}
              hint="Click Sync Month to generate dues for active employees, or add employees under Employee Setup."
            />
          ) : (
            <div className={tableCls.wrap}>
              <table className={tableCls.table}>
                <thead className={tableCls.thead}>
                  <tr>
                    <th className={tableCls.th}>Employee</th>
                    <th className={tableCls.th}>Designation</th>
                    <th className={tableCls.th}>Salary Amount</th>
                    <th className={tableCls.th}>Due Date</th>
                    <th className={tableCls.th}>Payment Status</th>
                    <th className={`${tableCls.th} text-right`}>Action</th>
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  {monthRecords.map((rec) => (
                    <tr key={rec.id} className={tableCls.tr}>
                      <td className={`${tableCls.td} font-medium text-plum`}>
                        {rec.employees?.name ?? "Employee"}
                      </td>
                      <td className={tableCls.td}>
                        {rec.employees?.role_title ?? "—"}
                        {rec.employees?.department ? ` · ${rec.employees.department}` : ""}
                      </td>
                      <td className={`${tableCls.td} font-semibold text-plum`}>{inr(rec.amount)}</td>
                      <td className={tableCls.td}>{rec.due_date ? fmtDate(rec.due_date) : "—"}</td>
                      <td className={tableCls.td}>
                        {rec.payment_status === "paid" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                            <CheckCircle2 className="h-3 w-3" /> Paid
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                            <Clock className="h-3 w-3" /> Pending
                          </span>
                        )}
                      </td>
                      <td className={`${tableCls.td} text-right`}>
                        {rec.payment_status === "pending" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMsg(null);
                              setPayModal(rec);
                            }}
                            className={btn.primary}
                          >
                            Mark as Paid
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setReceiptModal(rec)}
                            className={btn.secondary}
                          >
                            View Payment Details
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 2: EMPLOYEE SETUP */}
      {tab === "employees" && (
        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-champagne/40 px-5 py-3.5">
            <div>
              <h2 className="text-base font-semibold text-plum">Employee Salary Configuration</h2>
              <p className="text-xs text-muted">
                Configure employees once. Monthly salary records are generated automatically on the configured due date.
              </p>
            </div>
          </div>

          {employees.length === 0 ? (
            <EmptyState title="No employees configured" hint="Click Add Employee to set up recurring monthly salaries." />
          ) : (
            <div className={tableCls.wrap}>
              <table className={tableCls.table}>
                <thead className={tableCls.thead}>
                  <tr>
                    <th className={tableCls.th}>Employee</th>
                    <th className={tableCls.th}>Designation / Dept</th>
                    <th className={tableCls.th}>Monthly Salary</th>
                    <th className={tableCls.th}>Due Date</th>
                    <th className={tableCls.th}>Preferred Mode</th>
                    <th className={tableCls.th}>Joining Date</th>
                    <th className={tableCls.th}>Status</th>
                    <th className={`${tableCls.th} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  {employees.map((emp) => (
                    <tr key={emp.id} className={tableCls.tr}>
                      <td className={`${tableCls.td} font-medium text-plum`}>
                        {emp.name}
                        {emp.phone && <div className="text-xs text-muted">{emp.phone}</div>}
                      </td>
                      <td className={tableCls.td}>
                        {emp.role_title}
                        {emp.department && <div className="text-xs text-muted">{emp.department}</div>}
                      </td>
                      <td className={`${tableCls.td} font-semibold text-plum`}>{inr(emp.monthly_salary)}</td>
                      <td className={tableCls.td}>{ordinal(emp.salary_due_day)} of month</td>
                      <td className={`${tableCls.td} capitalize`}>
                        {(emp.payment_mode_preference || "bank_transfer").replace("_", " ")}
                      </td>
                      <td className={tableCls.td}>{fmtDate(emp.joining_date)}</td>
                      <td className={tableCls.td}>
                        {emp.is_active ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                            <UserCheck className="h-3 w-3" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium text-neutral-600 ring-1 ring-neutral-200">
                            <UserX className="h-3 w-3" /> Inactive
                          </span>
                        )}
                      </td>
                      <td className={`${tableCls.td} text-right`}>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditEmp(emp)}
                            className="rounded-lg border border-champagne/60 p-1.5 text-plum hover:bg-ivory"
                            title="Edit Employee & Salary"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveEmp(emp)}
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                            title={emp.record_count > 0 ? "Deactivate Employee (Has History)" : "Delete Employee"}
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
      )}

      {/* TAB 3: YEARLY REPORT */}
      {tab === "yearly" && (
        <Card className="overflow-hidden p-0">
          <div className="border-b border-champagne/40 px-5 py-3.5">
            <h2 className="text-base font-semibold text-plum">Yearly Salary Report — {filterYear}</h2>
            <p className="text-xs text-muted">Month-by-month breakdown of salary commitment, paid amounts, and pending dues.</p>
          </div>
          <div className={tableCls.wrap}>
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Month</th>
                  <th className={tableCls.th}>Employees</th>
                  <th className={tableCls.th}>Total Commitment</th>
                  <th className={tableCls.th}>Total Paid</th>
                  <th className={tableCls.th}>Pending</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {yearlySummary.map((row) => (
                  <tr key={row.month} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-plum`}>{row.label}</td>
                    <td className={tableCls.td}>{row.count}</td>
                    <td className={`${tableCls.td} font-semibold text-plum`}>{inr(row.total)}</td>
                    <td className={`${tableCls.td} font-medium text-emerald-700`}>{inr(row.paid)}</td>
                    <td className={`${tableCls.td} font-medium ${row.pending > 0 ? "text-red-600" : "text-muted"}`}>
                      {inr(row.pending)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 4: EMPLOYEE-WISE PAYMENT HISTORY */}
      {tab === "history" && (
        <Card className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-champagne/40 px-5 py-3.5">
            <div>
              <h2 className="text-base font-semibold text-plum">Employee-wise Payment History ({filterYear})</h2>
              <p className="text-xs text-muted">Complete historical salary ledger across active and deactivated staff.</p>
            </div>
            <select
              value={filterEmpId}
              onChange={(e) => setFilterEmpId(e.target.value)}
              className={`${inputCls} w-56`}
            >
              <option value="all">All Employees</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.role_title})
                </option>
              ))}
            </select>
          </div>
          {historyRecords.length === 0 ? (
            <EmptyState title="No salary history found" hint="Try selecting a different year or employee." />
          ) : (
            <div className={tableCls.wrap}>
              <table className={tableCls.table}>
                <thead className={tableCls.thead}>
                  <tr>
                    <th className={tableCls.th}>Period</th>
                    <th className={tableCls.th}>Employee</th>
                    <th className={tableCls.th}>Amount</th>
                    <th className={tableCls.th}>Due Date</th>
                    <th className={tableCls.th}>Paid Date</th>
                    <th className={tableCls.th}>Mode / Ref</th>
                    <th className={tableCls.th}>Status</th>
                    <th className={`${tableCls.th} text-right`}>Receipt</th>
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  {historyRecords.map((r) => (
                    <tr key={r.id} className={tableCls.tr}>
                      <td className={`${tableCls.td} font-medium text-plum`}>
                        {MONTHS[r.month - 1]} {r.year}
                      </td>
                      <td className={tableCls.td}>{r.employees?.name ?? "Employee"}</td>
                      <td className={`${tableCls.td} font-semibold text-plum`}>{inr(r.amount)}</td>
                      <td className={tableCls.td}>{r.due_date ? fmtDate(r.due_date) : "—"}</td>
                      <td className={tableCls.td}>{r.payment_date ? fmtDate(r.payment_date) : "—"}</td>
                      <td className={tableCls.td}>
                        <span className="rounded bg-plum/10 px-2 py-0.5 text-xs font-medium text-plum">
                          {paymentModeLabel(r.payment_mode)}
                        </span>
                        {r.transaction_reference && (
                          <span className="ml-1.5 text-xs text-muted">({r.transaction_reference})</span>
                        )}
                      </td>
                      <td className={tableCls.td}>
                        {r.payment_status === "paid" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                            Paid
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                            Pending
                          </span>
                        )}
                      </td>
                      <td className={`${tableCls.td} text-right`}>
                        {r.payment_status === "paid" ? (
                          <button type="button" onClick={() => setReceiptModal(r)} className={btn.secondary}>
                            Receipt
                          </button>
                        ) : (
                          <button type="button" onClick={() => setPayModal(r)} className={btn.primary}>
                            Mark Paid
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* MARK AS PAID MODAL */}
      {payModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-plum/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-champagne/60 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-lavender pb-3">
              <h3 className="text-lg font-semibold text-plum">Confirm Salary Payment</h3>
              <button type="button" onClick={() => setPayModal(null)} className="p-1 text-muted">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-champagne/50 bg-ivory p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Employee:</span>
                <span className="font-semibold text-plum">{payModal.employees?.name ?? "Employee"}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-muted">Period:</span>
                <span className="font-medium text-plum">
                  {MONTHS[payModal.month - 1]} {payModal.year}
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-muted">Salary Amount:</span>
                <span className="text-base font-bold text-plum">{inr(payModal.amount)}</span>
              </div>
            </div>

            <form action={handleMarkPaid} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-plum">Payment Date *</label>
                <input
                  name="payment_date"
                  type="date"
                  required
                  defaultValue={new Date().toISOString().slice(0, 10)}
                  className={inputCls}
                />
              </div>
              <div>
                <PaymentMethodTabs
                  name="payment_mode"
                  defaultValue={payModal.payment_mode || "bank_transfer"}
                  label="Payment Method *"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-plum">Transaction Reference (optional)</label>
                <input name="transaction_reference" type="text" placeholder="UTR / Cheque / Ref No." className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-plum">Notes (optional)</label>
                <textarea name="notes" rows={2} placeholder="Optional remarks..." className={inputCls} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayModal(null)} className={btn.secondary} disabled={isPending}>
                  Cancel
                </button>
                <button type="submit" disabled={isPending} className={btn.primary}>
                  {isPending ? "Recording..." : "Confirm & Mark as Paid"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW PAYMENT DETAILS / SALARY RECEIPT MODAL */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-plum/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-champagne bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-lavender pb-3">
              <div>
                <h3 className="text-lg font-semibold text-plum">S.M.S Party Hall — Salary Receipt</h3>
                <p className="text-xs text-muted">
                  Salary Period: {MONTHS[receiptModal.month - 1]} {receiptModal.year}
                </p>
              </div>
              <button type="button" onClick={() => setReceiptModal(null)} className="p-1 text-muted">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5 rounded-xl border border-champagne/50 bg-ivory/70 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Employee Name</span>
                <span className="font-semibold text-plum">{receiptModal.employees?.name ?? "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Designation</span>
                <span className="font-medium text-plum">{receiptModal.employees?.role_title ?? "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Salary Paid</span>
                <span className="text-base font-bold text-emerald-700">{inr(receiptModal.amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Payment Date</span>
                <span className="font-medium text-plum">
                  {receiptModal.payment_date ? fmtDate(receiptModal.payment_date) : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Payment Mode</span>
                <span className="font-medium capitalize text-plum">
                  {receiptModal.payment_mode.replace("_", " ")}
                </span>
              </div>
              {receiptModal.transaction_reference && (
                <div className="flex justify-between">
                  <span className="text-muted">Reference</span>
                  <span className="font-medium text-plum">{receiptModal.transaction_reference}</span>
                </div>
              )}
              {receiptModal.notes && (
                <div className="border-t border-champagne/40 pt-2 text-xs text-muted">
                  Notes: {receiptModal.notes}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => window.print()} className={btn.secondary}>
                <Printer className="h-4 w-4" /> Print Receipt
              </button>
              <button type="button" onClick={() => setReceiptModal(null)} className={btn.royal}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT EMPLOYEE MODAL */}
      {empModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-plum/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-champagne/60 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-lavender pb-3">
              <h3 className="text-lg font-semibold text-plum">
                {empModal.editing ? "Edit Employee & Salary" : "Add Recurring Salary Employee"}
              </h3>
              <button
                type="button"
                onClick={() => setEmpModal({ open: false, editing: null })}
                className="p-1 text-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form action={handleSaveEmp} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">Employee Name *</label>
                  <input
                    name="name"
                    required
                    defaultValue={empModal.editing?.name ?? ""}
                    placeholder="e.g. Manager, Janu"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">Designation *</label>
                  <input
                    name="role_title"
                    required
                    defaultValue={empModal.editing?.role_title ?? ""}
                    placeholder="e.g. Manager, Housekeeping"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">Department / Team</label>
                  <input
                    name="department"
                    defaultValue={empModal.editing?.department ?? ""}
                    placeholder="e.g. Operations"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">Phone</label>
                  <input name="phone" defaultValue={empModal.editing?.phone ?? ""} className={inputCls} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">Monthly Salary (₹) *</label>
                  <input
                    name="monthly_salary"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={empSalaryDraft}
                    onChange={(e) => setEmpSalaryDraft(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">Salary Due Day (1–28) *</label>
                  <input
                    name="salary_due_day"
                    type="number"
                    min={1}
                    max={28}
                    required
                    defaultValue={empModal.editing?.salary_due_day ?? 5}
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <PaymentMethodTabs
                    name="payment_mode_preference"
                    defaultValue={empModal.editing?.payment_mode_preference ?? "bank_transfer"}
                    label="Preferred Payment Method"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">Joining Date *</label>
                  <input
                    name="joining_date"
                    type="date"
                    required
                    defaultValue={empModal.editing?.joining_date ?? new Date().toISOString().slice(0, 10)}
                    className={inputCls}
                  />
                </div>
              </div>

              {empModal.editing && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-plum">Status</label>
                  <select
                    name="is_active"
                    defaultValue={empModal.editing.is_active ? "true" : "false"}
                    className={inputCls}
                  >
                    <option value="true">Active (Generates Monthly Salaries)</option>
                    <option value="false">Inactive (Paused, History Preserved)</option>
                  </select>
                </div>
              )}

              {salaryChanged && (
                <div className="rounded-xl border border-champagne bg-ivory p-3">
                  <p className="mb-1.5 text-xs font-semibold text-plum">
                    Salary Amount Changed ({inr(empModal.editing?.monthly_salary ?? 0)} → {inr(Number(empSalaryDraft || 0))})
                  </p>
                  <p className="mb-2 text-xs text-muted">
                    Previous paid salary records are never modified. Choose when the new salary applies to unpaid records:
                  </p>
                  <select name="effective_from" defaultValue="current_month" className={inputCls}>
                    <option value="current_month">Apply from Current Month (updates unpaid current/future dues)</option>
                    <option value="next_month">Apply from Next Month (keeps current month unchanged)</option>
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-lavender pt-3">
                <button
                  type="button"
                  onClick={() => setEmpModal({ open: false, editing: null })}
                  className={btn.secondary}
                  disabled={isPending}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isPending} className={btn.primary}>
                  {isPending ? "Saving..." : empModal.editing ? "Save Changes" : "Add Employee"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REMOVE / DEACTIVATE CONFIRMATION */}
      {confirmRemoveEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-plum/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-semibold text-plum">
              {confirmRemoveEmp.record_count > 0 ? "Deactivate Employee?" : "Delete Employee?"}
            </h3>
            <p className="mt-2 text-sm text-muted">
              {confirmRemoveEmp.record_count > 0
                ? `${confirmRemoveEmp.name} has ${confirmRemoveEmp.record_count} historical salary record(s). They will be deactivated so past records remain intact and no new monthly salaries are generated.`
                : `${confirmRemoveEmp.name} has no salary history and will be permanently deleted.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmRemoveEmp(null)} className={btn.secondary} disabled={isPending}>
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRemoveEmp}
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isPending ? "Processing..." : confirmRemoveEmp.record_count > 0 ? "Deactivate" : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
