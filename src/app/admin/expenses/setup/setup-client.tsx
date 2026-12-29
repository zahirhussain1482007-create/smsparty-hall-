"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Pencil,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  Tags,
  Power,
  X,
  CheckCircle2,
  Clock,
  History,
} from "lucide-react";
import { Card, EmptyState, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import {
  addTeamMember,
  deleteExpenseCategory,
  deleteSalaryRecord,
  deleteTeam,
  removeTeamMember,
  saveEmployee,
  saveExpenseCategory,
  saveSalaryRecord,
  saveTeam,
  toggleEmployee,
  toggleExpenseCategory,
  toggleTeam,
  updateTeamMember,
} from "../actions";

export interface TeamMemberRow {
  id: string;
  team_id: string;
  name: string;
  phone: string | null;
  role_label: string | null;
  is_active: boolean;
}

export interface TeamExpenseItem {
  id: string;
  booking_id: string;
  booking_label: string;
  category_name: string;
  assigned_to_name: string | null;
  amount: number;
  payment_date: string;
  payment_status: string;
}

export interface TeamRow {
  id: string;
  name: string;
  team_head: string | null;
  category_id: string | null;
  contact_details: string | null;
  default_notes: string | null;
  is_active: boolean;
  expense_team_members: TeamMemberRow[];
  expense_total?: number;
  expense_count?: number;
  expense_items?: TeamExpenseItem[];
}

export interface EmployeeRow {
  id: string;
  name: string;
  role_title: string;
  phone: string | null;
  monthly_salary: number;
  is_active: boolean;
}

export interface SalaryRecordRow {
  id: string;
  employee_id: string;
  month: number;
  year: number;
  amount: number;
  payment_date: string | null;
  payment_mode: string;
  payment_status: "paid" | "pending";
  notes: string | null;
  employees?: { name: string; role_title: string } | null;
}

export interface CategoryRow {
  id: string;
  name: string;
  scope: "function" | "monthly" | "both";
  expense_type: "fixed" | "quantity";
  unit_name: string | null;
  default_rate: number | null;
  is_active: boolean;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function ActivePill({ active }: { active: boolean }) {
  return active ? (
    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
      Active
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium text-neutral-600 ring-1 ring-neutral-200">
      Inactive
    </span>
  );
}

export function SetupClient({
  teams,
  employees,
  salaryRecords,
  categories,
}: {
  teams: TeamRow[];
  employees: EmployeeRow[];
  salaryRecords: SalaryRecordRow[];
  categories: CategoryRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<"teams" | "categories" | "salaries">("teams");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [teamModal, setTeamModal] = useState<{ open: boolean; editing: TeamRow | null }>({ open: false, editing: null });
  const [memberModal, setMemberModal] = useState<{ team: TeamRow; editing: TeamMemberRow | null } | null>(null);
  const [historyTeam, setHistoryTeam] = useState<TeamRow | null>(null);

  const [empModal, setEmpModal] = useState<{ open: boolean; editing: EmployeeRow | null }>({ open: false, editing: null });
  const [salModal, setSalModal] = useState<{ open: boolean; editing: SalaryRecordRow | null }>({ open: false, editing: null });

  const [catModal, setCatModal] = useState<{ open: boolean; editing: CategoryRow | null }>({ open: false, editing: null });
  const [catTypeDraft, setCatTypeDraft] = useState<"fixed" | "quantity">("fixed");

  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  function runAction(fn: () => Promise<void>, onDone?: () => void) {
    setErrorMsg(null);
    startTransition(async () => {
      try {
        await fn();
        onDone?.();
        router.refresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Operation failed.");
      }
    });
  }

  function openCatModal(editing: CategoryRow | null) {
    setCatTypeDraft(editing?.expense_type ?? "fixed");
    setCatModal({ open: true, editing });
  }

  return (
    <div className="space-y-6">
      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("teams")}
          className={tab === "teams" ? btn.royal : btn.secondary}
        >
          <Users className="h-4 w-4" /> Cleaning &amp; Operational Teams ({teams.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("categories")}
          className={tab === "categories" ? btn.royal : btn.secondary}
        >
          <Tags className="h-4 w-4" /> Expense Categories &amp; Rates ({categories.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("salaries")}
          className={tab === "salaries" ? btn.royal : btn.secondary}
        >
          <Wallet className="h-4 w-4" /> Legacy Salary Master ({employees.length})
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {/* A. TEAM MANAGEMENT */}
      {tab === "teams" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#302039]">Teams, Team Heads &amp; Members</h2>
              <p className="text-xs text-[#50365F]">
                Maintain Team A / Team B / Team C, assign team heads, and manage staff members without re-entering them on function days.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTeamModal({ open: true, editing: null })}
              className={btn.primary}
            >
              <Plus className="h-4 w-4" /> Add New Team
            </button>
          </div>

          {teams.length === 0 ? (
            <Card>
              <EmptyState title="No teams configured" hint="Create your first team to assign function expenses." />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {teams.map((team) => (
                <Card key={team.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-[#E9E2ED] pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-[#302039]">{team.name}</h3>
                        <ActivePill active={team.is_active} />
                      </div>
                      {team.team_head && (
                        <p className="mt-0.5 text-xs font-medium text-[#302039]">
                          Team Head: <span className="text-[#50365F]">{team.team_head}</span>
                        </p>
                      )}
                      {team.contact_details && (
                        <p className="mt-0.5 text-xs text-[#50365F]">Contact: {team.contact_details}</p>
                      )}
                      {team.default_notes && (
                        <p className="mt-0.5 text-xs text-neutral-500">{team.default_notes}</p>
                      )}
                      <div className="mt-1.5 flex items-center gap-3 text-xs font-medium text-[#50365F]">
                        <span>
                          Expenses: {team.expense_count ?? 0} ({inr(team.expense_total ?? 0)})
                        </span>
                        {(team.expense_count ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => setHistoryTeam(team)}
                            className="inline-flex items-center gap-1 text-[#302039] underline hover:text-[#50365F]"
                          >
                            <History className="h-3 w-3" /> View History
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setMemberModal({ team, editing: null })}
                        className="rounded-lg border border-[#E9E2ED] p-1.5 text-[#50365F] hover:bg-[#F7F4EF]"
                        title="Add Member"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setTeamModal({ open: true, editing: team })}
                        className="rounded-lg border border-[#E9E2ED] p-1.5 text-[#50365F] hover:bg-[#F7F4EF]"
                        title="Edit Team & Head"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => runAction(() => toggleTeam(team.id, team.is_active))}
                        className="rounded-lg border border-[#E9E2ED] p-1.5 text-[#50365F] hover:bg-[#F7F4EF]"
                        title={team.is_active ? "Deactivate Team" : "Activate Team"}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            title: "Delete Team?",
                            message:
                              (team.expense_count ?? 0) > 0
                                ? `"${team.name}" has historical expenses and will be soft-deleted so past financial records remain intact.`
                                : `Permanently delete "${team.name}"?`,
                            onConfirm: () => deleteTeam(team.id),
                          })
                        }
                        className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                        title="Delete Team"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Team Members */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-xs font-medium text-[#50365F]">
                        Members ({team.expense_team_members?.length ?? 0})
                      </span>
                      <button
                        type="button"
                        onClick={() => setMemberModal({ team, editing: null })}
                        className="text-xs font-medium text-[#302039] underline hover:text-[#50365F]"
                      >
                        + Add Member
                      </button>
                    </div>
                    {!team.expense_team_members || team.expense_team_members.length === 0 ? (
                      <p className="text-xs text-neutral-400">No members added yet.</p>
                    ) : (
                      <ul className="divide-y divide-[#E9E2ED] rounded-xl border border-[#E9E2ED] bg-[#F7F4EF]/50">
                        {team.expense_team_members.map((m) => (
                          <li key={m.id} className="flex items-center justify-between px-3 py-1.5 text-xs">
                            <div>
                              <span className="font-medium text-[#302039]">{m.name}</span>
                              {m.role_label && <span className="ml-1.5 text-[#50365F]">({m.role_label})</span>}
                              {m.phone && <span className="ml-2 text-neutral-500">{m.phone}</span>}
                            </div>
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setMemberModal({ team, editing: m })}
                                className="text-[#50365F] hover:text-[#302039]"
                                title="Edit Member"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => runAction(() => removeTeamMember(m.id))}
                                className="text-red-600 hover:text-red-800"
                                title="Remove Member"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* B. EXPENSE CATEGORY MANAGEMENT */}
      {tab === "categories" && (
        <Card className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9E2ED] px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-[#302039]">Expense Categories &amp; Quantity Rates</h2>
              <p className="text-xs text-[#50365F]">
                Configure Fixed Amount or Quantity-Based categories (e.g., Garbage Bags @ ₹50/Bag). Editing rates never alters historical expenses.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCatModal(null)}
              className={btn.primary}
            >
              <Plus className="h-4 w-4" /> Add Category
            </button>
          </div>
          {categories.length === 0 ? (
            <EmptyState title="No categories found" hint="Add categories for function or monthly expenses." />
          ) : (
            <div className={tableCls.wrap}>
              <table className={tableCls.table}>
                <thead className={tableCls.thead}>
                  <tr>
                    <th className={tableCls.th}>Category Name</th>
                    <th className={tableCls.th}>Scope</th>
                    <th className={tableCls.th}>Expense Type</th>
                    <th className={tableCls.th}>Unit &amp; Default Rate</th>
                    <th className={tableCls.th}>Status</th>
                    <th className={`${tableCls.th} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  {categories.map((cat) => (
                    <tr key={cat.id} className={tableCls.tr}>
                      <td className={`${tableCls.td} font-medium text-[#302039]`}>{cat.name}</td>
                      <td className={`${tableCls.td} capitalize`}>
                        {cat.scope === "both" ? "Function & Monthly" : `${cat.scope} Expenses`}
                      </td>
                      <td className={tableCls.td}>
                        {cat.expense_type === "quantity" ? "Quantity Based" : "Fixed Amount"}
                      </td>
                      <td className={tableCls.td}>
                        {cat.expense_type === "quantity"
                          ? `${inr(cat.default_rate ?? 0)} / ${cat.unit_name || "Unit"}`
                          : "—"}
                      </td>
                      <td className={tableCls.td}>
                        <ActivePill active={cat.is_active} />
                      </td>
                      <td className={`${tableCls.td} text-right`}>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openCatModal(cat)}
                            className="rounded-lg border border-[#E9E2ED] p-1.5 text-[#50365F] hover:bg-[#F7F4EF]"
                            title="Edit Category & Rate"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => runAction(() => toggleExpenseCategory(cat.id, cat.is_active))}
                            className="rounded-lg border border-[#E9E2ED] p-1.5 text-[#50365F] hover:bg-[#F7F4EF]"
                            title={cat.is_active ? "Deactivate" : "Activate"}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: "Delete Category?",
                                message: `Remove "${cat.name}"? If historical expense records exist, it will be soft-deleted to preserve financial data.`,
                                onConfirm: () => deleteExpenseCategory(cat.id),
                              })
                            }
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                            title="Delete Category"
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

      {/* C. SALARY & EMPLOYEE MANAGEMENT SHORTCUT */}
      {tab === "salaries" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D6B875]/60 bg-[#F7F4EF] px-4 py-3 text-xs text-[#302039]">
            <span>
              Recurring employee salaries and due dates are managed in{" "}
              <Link href="/admin/expenses/salaries" className="font-semibold underline">
                Salary Management
              </Link>
              .
            </span>
            <Link href="/admin/expenses/salaries" className={btn.royal}>
              Open Salary Management
            </Link>
          </div>

          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9E2ED] px-5 py-4">
              <h2 className="text-base font-semibold text-[#302039]">Employees ({employees.length})</h2>
              <button
                type="button"
                onClick={() => setEmpModal({ open: true, editing: null })}
                className={btn.primary}
              >
                <Plus className="h-4 w-4" /> Add Employee
              </button>
            </div>
            {employees.length === 0 ? (
              <EmptyState title="No employees found" hint="Add employees to track monthly salaries." />
            ) : (
              <div className={tableCls.wrap}>
                <table className={tableCls.table}>
                  <thead className={tableCls.thead}>
                    <tr>
                      <th className={tableCls.th}>Employee Name</th>
                      <th className={tableCls.th}>Role</th>
                      <th className={tableCls.th}>Monthly Salary</th>
                      <th className={tableCls.th}>Status</th>
                      <th className={`${tableCls.th} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className={tableCls.tbody}>
                    {employees.map((emp) => (
                      <tr key={emp.id} className={tableCls.tr}>
                        <td className={`${tableCls.td} font-medium text-[#302039]`}>{emp.name}</td>
                        <td className={tableCls.td}>{emp.role_title}</td>
                        <td className={`${tableCls.td} font-semibold text-[#302039]`}>{inr(emp.monthly_salary)}</td>
                        <td className={tableCls.td}>
                          <ActivePill active={emp.is_active} />
                        </td>
                        <td className={`${tableCls.td} text-right`}>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEmpModal({ open: true, editing: emp })}
                              className="rounded-lg border border-[#E9E2ED] p-1.5 text-[#50365F] hover:bg-[#F7F4EF]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => runAction(() => toggleEmployee(emp.id, emp.is_active))}
                              className="rounded-lg border border-[#E9E2ED] p-1.5 text-[#50365F] hover:bg-[#F7F4EF]"
                            >
                              <Power className="h-3.5 w-3.5" />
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

          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9E2ED] px-5 py-4">
              <h2 className="text-base font-semibold text-[#302039]">Recent Salary Records</h2>
              <button type="button" onClick={() => setSalModal({ open: true, editing: null })} className={btn.royal}>
                <Plus className="h-4 w-4" /> Record Salary
              </button>
            </div>
            {salaryRecords.length === 0 ? (
              <EmptyState title="No salary records yet" hint="Record a salary entry for an employee." />
            ) : (
              <div className={tableCls.wrap}>
                <table className={tableCls.table}>
                  <thead className={tableCls.thead}>
                    <tr>
                      <th className={tableCls.th}>Employee</th>
                      <th className={tableCls.th}>Period</th>
                      <th className={tableCls.th}>Amount</th>
                      <th className={tableCls.th}>Status</th>
                      <th className={`${tableCls.th} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className={tableCls.tbody}>
                    {salaryRecords.slice(0, 15).map((sr) => (
                      <tr key={sr.id} className={tableCls.tr}>
                        <td className={`${tableCls.td} font-medium text-[#302039]`}>{sr.employees?.name ?? "Employee"}</td>
                        <td className={tableCls.td}>{MONTHS[(sr.month || 1) - 1]} {sr.year}</td>
                        <td className={`${tableCls.td} font-semibold text-[#302039]`}>{inr(sr.amount)}</td>
                        <td className={tableCls.td}>
                          {sr.payment_status === "paid" ? (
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
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: "Delete Salary Record?",
                                message: `Delete salary record for ${sr.employees?.name ?? "employee"}?`,
                                onConfirm: () => deleteSalaryRecord(sr.id),
                              })
                            }
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Team Modal */}
      {teamModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302039]/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#D6B875]/40 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E9E2ED] pb-3">
              <h3 className="text-lg font-semibold text-[#302039]">
                {teamModal.editing ? "Edit Team" : "Add New Team"}
              </h3>
              <button type="button" onClick={() => setTeamModal({ open: false, editing: null })} className="p-1 text-neutral-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              action={(fd) => {
                if (teamModal.editing) fd.set("id", teamModal.editing.id);
                runAction(() => saveTeam(fd), () => setTeamModal({ open: false, editing: null }));
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Team Name *</label>
                <input name="name" required defaultValue={teamModal.editing?.name ?? ""} placeholder="e.g. Cleaning Team A" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Team Head / Lead</label>
                <input name="team_head" defaultValue={teamModal.editing?.team_head ?? ""} placeholder="Responsible team head name" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Linked Expense Category</label>
                <select name="category_id" defaultValue={teamModal.editing?.category_id ?? ""} className={inputCls}>
                  <option value="">General / Unlinked</option>
                  {categories
                    .filter((c) => c.scope === "function" || c.scope === "both")
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Contact Details</label>
                <input name="contact_details" defaultValue={teamModal.editing?.contact_details ?? ""} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Default Notes</label>
                <textarea name="default_notes" rows={2} defaultValue={teamModal.editing?.default_notes ?? ""} className={inputCls} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setTeamModal({ open: false, editing: null })} className={btn.secondary}>
                  Cancel
                </button>
                <button type="submit" disabled={isPending} className={btn.primary}>
                  {isPending ? "Saving..." : "Save Team"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Team Member Modal */}
      {memberModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302039]/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#D6B875]/40 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E9E2ED] pb-3">
              <h3 className="text-lg font-semibold text-[#302039]">
                {memberModal.editing ? "Edit Team Member" : `Add Member to ${memberModal.team.name}`}
              </h3>
              <button type="button" onClick={() => setMemberModal(null)} className="p-1 text-neutral-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              action={(fd) => {
                if (memberModal.editing) {
                  fd.set("id", memberModal.editing.id);
                  runAction(() => updateTeamMember(fd), () => setMemberModal(null));
                } else {
                  fd.set("team_id", memberModal.team.id);
                  runAction(() => addTeamMember(fd), () => setMemberModal(null));
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Member Name *</label>
                <input name="name" required defaultValue={memberModal.editing?.name ?? ""} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Role / Label</label>
                <input name="role_label" defaultValue={memberModal.editing?.role_label ?? ""} placeholder="e.g. Lead Cleaner" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Phone</label>
                <input name="phone" defaultValue={memberModal.editing?.phone ?? ""} className={inputCls} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setMemberModal(null)} className={btn.secondary}>
                  Cancel
                </button>
                <button type="submit" disabled={isPending} className={btn.primary}>
                  {isPending ? "Saving..." : memberModal.editing ? "Update Member" : "Add Member"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Team Expense History Modal */}
      {historyTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302039]/50 p-4 backdrop-blur-xs">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D6B875]/40 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E9E2ED] pb-3">
              <div>
                <h3 className="text-lg font-semibold text-[#302039]">{historyTeam.name} — Expense History</h3>
                <p className="text-xs text-[#50365F]">
                  {historyTeam.expense_count ?? 0} entries · Total {inr(historyTeam.expense_total ?? 0)}
                </p>
              </div>
              <button type="button" onClick={() => setHistoryTeam(null)} className="p-1 text-neutral-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className={tableCls.wrap}>
              <table className={tableCls.table}>
                <thead className={tableCls.thead}>
                  <tr>
                    <th className={tableCls.th}>Booking</th>
                    <th className={tableCls.th}>Team Head</th>
                    <th className={tableCls.th}>Date</th>
                    <th className={tableCls.th}>Amount</th>
                    <th className={tableCls.th}>Status</th>
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  {(historyTeam.expense_items ?? []).map((item) => (
                    <tr key={item.id} className={tableCls.tr}>
                      <td className={tableCls.td}>
                        <Link href={`/admin/expenses/functions?booking=${item.booking_id}`} className="font-medium text-[#302039] underline">
                          {item.booking_label}
                        </Link>
                      </td>
                      <td className={tableCls.td}>{item.assigned_to_name || "—"}</td>
                      <td className={tableCls.td}>{fmtDate(item.payment_date)}</td>
                      <td className={`${tableCls.td} font-semibold text-[#302039]`}>{inr(item.amount)}</td>
                      <td className={`${tableCls.td} capitalize`}>{item.payment_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Category Modal */}
      {catModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302039]/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#D6B875]/40 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E9E2ED] pb-3">
              <h3 className="text-lg font-semibold text-[#302039]">
                {catModal.editing ? "Edit Category" : "Add Expense Category"}
              </h3>
              <button type="button" onClick={() => setCatModal({ open: false, editing: null })} className="p-1 text-neutral-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              action={(fd) => {
                if (catModal.editing) fd.set("id", catModal.editing.id);
                runAction(() => saveExpenseCategory(fd), () => setCatModal({ open: false, editing: null }));
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Category Name *</label>
                <input name="name" required defaultValue={catModal.editing?.name ?? ""} className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#302039]">Assigned To *</label>
                  <select name="scope" required defaultValue={catModal.editing?.scope ?? "function"} className={inputCls}>
                    <option value="function">Function Expenses</option>
                    <option value="monthly">Monthly Expenses</option>
                    <option value="both">Both</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#302039]">Expense Type *</label>
                  <select
                    name="expense_type"
                    value={catTypeDraft}
                    onChange={(e) => setCatTypeDraft(e.target.value as "fixed" | "quantity")}
                    className={inputCls}
                  >
                    <option value="fixed">Fixed Amount</option>
                    <option value="quantity">Quantity Based</option>
                  </select>
                </div>
              </div>
              {catTypeDraft === "quantity" && (
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#D6B875]/50 bg-[#F7F4EF] p-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#302039]">Unit Name *</label>
                    <input
                      name="unit_name"
                      required
                      defaultValue={catModal.editing?.unit_name ?? "Bag"}
                      placeholder="e.g. Bag, Hour"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#302039]">Default Rate (₹) *</label>
                    <input
                      name="default_rate"
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      defaultValue={catModal.editing?.default_rate ?? 50}
                      className={inputCls}
                    />
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCatModal({ open: false, editing: null })} className={btn.secondary}>
                  Cancel
                </button>
                <button type="submit" disabled={isPending} className={btn.primary}>
                  {isPending ? "Saving..." : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Employee Modal */}
      {empModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302039]/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#D6B875]/40 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E9E2ED] pb-3">
              <h3 className="text-lg font-semibold text-[#302039]">
                {empModal.editing ? "Edit Employee" : "Add Employee"}
              </h3>
              <button type="button" onClick={() => setEmpModal({ open: false, editing: null })} className="p-1 text-neutral-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              action={(fd) => {
                if (empModal.editing) fd.set("id", empModal.editing.id);
                runAction(() => saveEmployee(fd), () => setEmpModal({ open: false, editing: null }));
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Employee Name *</label>
                <input name="name" required defaultValue={empModal.editing?.name ?? ""} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Role Title *</label>
                <input name="role_title" required defaultValue={empModal.editing?.role_title ?? ""} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Monthly Salary (₹) *</label>
                <input name="monthly_salary" type="number" step="0.01" min="0" required defaultValue={empModal.editing?.monthly_salary ?? ""} className={inputCls} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEmpModal({ open: false, editing: null })} className={btn.secondary}>Cancel</button>
                <button type="submit" disabled={isPending} className={btn.primary}>Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Salary Record Modal */}
      {salModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302039]/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#D6B875]/40 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E9E2ED] pb-3">
              <h3 className="text-lg font-semibold text-[#302039]">Record Salary</h3>
              <button type="button" onClick={() => setSalModal({ open: false, editing: null })} className="p-1 text-neutral-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              action={(fd) => {
                runAction(() => saveSalaryRecord(fd), () => setSalModal({ open: false, editing: null }));
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#302039]">Employee *</label>
                <select name="employee_id" required defaultValue={employees[0]?.id ?? ""} className={inputCls}>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.name} ({inr(e.monthly_salary)})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select name="month" required defaultValue={new Date().getMonth() + 1} className={inputCls}>
                  {MONTHS.map((m, idx) => <option key={m} value={idx + 1}>{m}</option>)}
                </select>
                <input name="year" type="number" required defaultValue={new Date().getFullYear()} className={inputCls} />
              </div>
              <input name="amount" type="number" step="0.01" min="0.01" required defaultValue={employees[0]?.monthly_salary ?? ""} className={inputCls} />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSalModal({ open: false, editing: null })} className={btn.secondary}>Cancel</button>
                <button type="submit" disabled={isPending} className={btn.primary}>Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302039]/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-semibold text-[#302039]">{confirmAction.title}</h3>
            <p className="mt-2 text-sm text-[#50365F]">{confirmAction.message}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmAction(null)} className={btn.secondary} disabled={isPending}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => runAction(confirmAction.onConfirm, () => setConfirmAction(null))}
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isPending ? "Processing..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
