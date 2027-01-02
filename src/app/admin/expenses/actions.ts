"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";

async function logAudit(
  supabase: Awaited<ReturnType<typeof createClient>>,
  actorId: string,
  action: string,
  entityTable: string,
  recordId: string | null,
  oldData: unknown,
  newData: unknown,
) {
  await supabase.from("expense_audit_logs").insert({
    actor_id: actorId,
    action,
    entity_table: entityTable,
    record_id: recordId,
    old_data: oldData as Record<string, unknown> | null,
    new_data: newData as Record<string, unknown> | null,
  });
}

async function uploadProof(
  supabase: Awaited<ReturnType<typeof createClient>>,
  folder: string,
  file: File | null,
): Promise<string | null> {
  if (!file || file.size === 0) return null;
  const ext = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "bin";
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from("expense-proofs").upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  return error ? null : path;
}

function revalidateAllExpenses() {
  revalidatePath("/admin/expenses");
  revalidatePath("/admin/expenses/functions");
  revalidatePath("/admin/expenses/salaries");
  revalidatePath("/admin/expenses/monthly");
  revalidatePath("/admin/expenses/setup");
  revalidatePath("/admin/reports");
  revalidatePath("/admin");
}

// ───────────────────────── Function Expenses ─────────────────────────
export async function saveFunctionExpense(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const me = await requireAdmin();
  const supabase = await createClient();

  const id = String(formData.get("id") ?? "");
  const booking_id = String(formData.get("booking_id") ?? "");
  const category_id = String(formData.get("category_id") ?? "") || null;
  const team_id = String(formData.get("team_id") ?? "") || null;
  const category_name = String(formData.get("category_name") ?? "").trim();
  const assigned_to_name = String(formData.get("assigned_to_name") ?? "").trim() || null;
  const description = String(formData.get("description") ?? "").trim() || null;
  const quantityRaw = formData.get("quantity");
  const unitRateRaw = formData.get("unit_rate");
  const quantity = quantityRaw !== null && String(quantityRaw).trim() !== "" ? Number(quantityRaw) : null;
  const unit_rate = unitRateRaw !== null && String(unitRateRaw).trim() !== "" ? Number(unitRateRaw) : null;
  const unit_name = String(formData.get("unit_name") ?? "").trim() || null;
  let team_name_snapshot = String(formData.get("team_name_snapshot") ?? "").trim() || null;

  const payment_mode = String(formData.get("payment_mode") ?? "cash");
  const payment_date = String(formData.get("payment_date") ?? "") || new Date().toISOString().slice(0, 10);
  const payment_status = String(formData.get("payment_status") ?? "paid") === "pending" ? "pending" : "paid";
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const proofFile = formData.get("proof") as File | null;

  let amount = Number(formData.get("amount"));
  if (quantity !== null && unit_rate !== null && quantity > 0 && unit_rate >= 0) {
    amount = Number((quantity * unit_rate).toFixed(2));
  }

  if (!booking_id || Number.isNaN(amount) || amount < 0) {
    return { ok: false, error: "Select a booking and enter a valid non-negative amount." };
  }

  if (team_id && !team_name_snapshot) {
    const { data: t } = await supabase.from("expense_teams").select("name").eq("id", team_id).maybeSingle();
    team_name_snapshot = t?.name ?? null;
  }

  // Block silent modification if function statement is closed
  const { data: closure } = await supabase
    .from("function_expense_closures")
    .select("is_closed")
    .eq("booking_id", booking_id)
    .maybeSingle();
  if (closure?.is_closed) {
    return { ok: false, error: "This function's expense statement is closed. Reopen it with a reason before making changes." };
  }

  let resolvedCatName = category_name;
  if (!resolvedCatName && category_id) {
    const { data: cat } = await supabase.from("expense_categories").select("name").eq("id", category_id).maybeSingle();
    resolvedCatName = cat?.name ?? "Other Expenses";
  }
  if (!resolvedCatName) resolvedCatName = "Other Expenses";

  const proof_path = await uploadProof(supabase, `functions/${booking_id}`, proofFile);

  if (id) {
    const { data: prev } = await supabase.from("function_expenses").select("*").eq("id", id).maybeSingle();
    const { error } = await supabase
      .from("function_expenses")
      .update({
        category_id,
        team_id,
        team_name_snapshot,
        category_name: resolvedCatName,
        assigned_to_name,
        description,
        quantity,
        unit_name,
        unit_rate,
        amount,
        payment_mode,
        payment_date,
        payment_status,
        notes,
        ...(proof_path ? { proof_path } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
    await logAudit(supabase, me.id, "update_function_expense", "function_expenses", id, prev, { amount, quantity, unit_rate, payment_status, category_name: resolvedCatName });
  } else {
    const { data: ins, error } = await supabase
      .from("function_expenses")
      .insert({
        booking_id,
        category_id,
        team_id,
        team_name_snapshot,
        category_name: resolvedCatName,
        assigned_to_name,
        description,
        quantity,
        unit_name,
        unit_rate,
        amount,
        payment_mode,
        payment_date,
        payment_status,
        notes,
        proof_path,
        recorded_by: me.id,
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    await logAudit(supabase, me.id, "create_function_expense", "function_expenses", ins?.id ?? null, null, { booking_id, amount, quantity, unit_rate, category_name: resolvedCatName });
  }

  revalidateAllExpenses();
  return { ok: true };
}

export async function deleteFunctionExpense(id: string, bookingId: string) {
  const me = await requireAdmin();
  const supabase = await createClient();

  const { data: closure } = await supabase
    .from("function_expense_closures")
    .select("is_closed")
    .eq("booking_id", bookingId)
    .maybeSingle();
  if (closure?.is_closed) return;

  const { data: prev } = await supabase.from("function_expenses").select("*").eq("id", id).maybeSingle();
  await supabase.from("function_expenses").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  await logAudit(supabase, me.id, "delete_function_expense", "function_expenses", id, prev, { deleted: true });
  revalidateAllExpenses();
}

export async function closeFunctionStatement(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const booking_id = String(formData.get("booking_id") ?? "");
  const notes = String(formData.get("notes") ?? "").trim() || null;
  if (!booking_id) return;

  await supabase.from("function_expense_closures").upsert(
    {
      booking_id,
      is_closed: true,
      closed_by: me.id,
      closed_at: new Date().toISOString(),
      notes,
    },
    { onConflict: "booking_id" },
  );
  await logAudit(supabase, me.id, "close_function_statement", "function_expense_closures", booking_id, null, { is_closed: true, notes });
  revalidateAllExpenses();
}

export async function reopenFunctionStatement(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const booking_id = String(formData.get("booking_id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!booking_id || !reason) return;

  await supabase
    .from("function_expense_closures")
    .update({
      is_closed: false,
      reopened_by: me.id,
      reopened_at: new Date().toISOString(),
      reopen_reason: reason,
    })
    .eq("booking_id", booking_id);
  await logAudit(supabase, me.id, "reopen_function_statement", "function_expense_closures", booking_id, { is_closed: true }, { is_closed: false, reason });
  revalidateAllExpenses();
}

// ───────────────────────── Monthly Expenses ─────────────────────────
export async function saveMonthlyExpense(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const me = await requireAdmin();
  const supabase = await createClient();

  const id = String(formData.get("id") ?? "");
  const category_id = String(formData.get("category_id") ?? "") || null;
  const category_name = String(formData.get("category_name") ?? "").trim();
  const payee_name = String(formData.get("payee_name") ?? "").trim();
  const month = Number(formData.get("month"));
  const year = Number(formData.get("year"));
  const amount = Number(formData.get("amount"));
  const payment_date = String(formData.get("payment_date") ?? "") || null;
  const payment_mode = String(formData.get("payment_mode") ?? "cash");
  const payment_status = String(formData.get("payment_status") ?? "pending") === "paid" ? "paid" : "pending";
  const billing_period = String(formData.get("billing_period") ?? "").trim() || null;
  const bill_number = String(formData.get("bill_number") ?? "").trim() || null;
  const due_date = String(formData.get("due_date") ?? "") || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const proofFile = formData.get("proof") as File | null;

  if (!payee_name || !month || !year || Number.isNaN(amount) || amount < 0) {
    return { ok: false, error: "Payee name, month, year, and valid amount are required." };
  }

  let resolvedCat = category_name;
  if (!resolvedCat && category_id) {
    const { data: cat } = await supabase.from("expense_categories").select("name").eq("id", category_id).maybeSingle();
    resolvedCat = cat?.name ?? "Other Expenses";
  }
  if (!resolvedCat) resolvedCat = "Other Expenses";

  const proof_path = await uploadProof(supabase, `monthly/${year}-${month}`, proofFile);

  if (id) {
    const { data: prev } = await supabase.from("monthly_expenses").select("*").eq("id", id).maybeSingle();
    const { error } = await supabase
      .from("monthly_expenses")
      .update({
        category_id,
        category_name: resolvedCat,
        payee_name,
        month,
        year,
        amount,
        payment_date,
        payment_mode,
        payment_status,
        billing_period,
        bill_number,
        due_date,
        notes,
        ...(proof_path ? { proof_path } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
    await logAudit(supabase, me.id, "update_monthly_expense", "monthly_expenses", id, prev, { amount, payment_status, payee_name });
  } else {
    const { data: ins, error } = await supabase
      .from("monthly_expenses")
      .insert({
        category_id,
        category_name: resolvedCat,
        payee_name,
        month,
        year,
        amount,
        payment_date,
        payment_mode,
        payment_status,
        billing_period,
        bill_number,
        due_date,
        notes,
        proof_path,
        recorded_by: me.id,
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    await logAudit(supabase, me.id, "create_monthly_expense", "monthly_expenses", ins?.id ?? null, null, { amount, payee_name, month, year });
  }

  revalidateAllExpenses();
  return { ok: true };
}

export async function deleteMonthlyExpense(id: string) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const { data: prev } = await supabase.from("monthly_expenses").select("*").eq("id", id).maybeSingle();
  await supabase.from("monthly_expenses").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  await logAudit(supabase, me.id, "delete_monthly_expense", "monthly_expenses", id, prev, { deleted: true });
  revalidateAllExpenses();
}

// ───────────────────────── Teams & Members ─────────────────────────
export async function saveTeam(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const team_head = String(formData.get("team_head") ?? "").trim() || null;
  const category_id = String(formData.get("category_id") ?? "").trim() || null;
  const contact_details = String(formData.get("contact_details") ?? "").trim() || null;
  const default_notes = String(formData.get("default_notes") ?? "").trim() || null;
  if (!name) return;

  if (id) {
    await supabase.from("expense_teams").update({ name, team_head, category_id, contact_details, default_notes }).eq("id", id);
    await logAudit(supabase, me.id, "update_team", "expense_teams", id, null, { name, team_head });
  } else {
    const { data } = await supabase.from("expense_teams").insert({ name, team_head, category_id, contact_details, default_notes }).select("id").single();
    await logAudit(supabase, me.id, "create_team", "expense_teams", data?.id ?? null, null, { name, team_head });
  }
  revalidateAllExpenses();
}

export async function toggleTeam(id: string, isActive: boolean) {
  const me = await requireAdmin();
  const supabase = await createClient();
  await supabase.from("expense_teams").update({ is_active: !isActive }).eq("id", id);
  await logAudit(supabase, me.id, "toggle_team", "expense_teams", id, { is_active: isActive }, { is_active: !isActive });
  revalidateAllExpenses();
}

export async function deleteTeam(id: string) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const { count } = await supabase
    .from("function_expenses")
    .select("id", { count: "exact", head: true })
    .eq("team_id", id);

  if ((count ?? 0) > 0) {
    await supabase.from("expense_teams").update({ deleted_at: new Date().toISOString(), is_active: false }).eq("id", id);
    await logAudit(supabase, me.id, "soft_delete_team", "expense_teams", id, null, { soft_deleted: true });
  } else {
    await supabase.from("expense_teams").delete().eq("id", id);
    await logAudit(supabase, me.id, "delete_team", "expense_teams", id, null, { deleted: true });
  }
  revalidateAllExpenses();
}

export async function addTeamMember(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const team_id = String(formData.get("team_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const role_label = String(formData.get("role_label") ?? "").trim() || null;
  if (!team_id || !name) return;

  const { data } = await supabase.from("expense_team_members").insert({ team_id, name, phone, role_label }).select("id").single();
  await logAudit(supabase, me.id, "add_team_member", "expense_team_members", data?.id ?? null, null, { team_id, name });
  revalidateAllExpenses();
}

export async function updateTeamMember(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const role_label = String(formData.get("role_label") ?? "").trim() || null;
  if (!id || !name) return;

  await supabase.from("expense_team_members").update({ name, phone, role_label }).eq("id", id);
  await logAudit(supabase, me.id, "update_team_member", "expense_team_members", id, null, { name, phone, role_label });
  revalidateAllExpenses();
}

export async function removeTeamMember(id: string) {
  const me = await requireAdmin();
  const supabase = await createClient();
  await supabase.from("expense_team_members").delete().eq("id", id);
  await logAudit(supabase, me.id, "remove_team_member", "expense_team_members", id, null, { removed: true });
  revalidateAllExpenses();
}

// ───────────────────────── Employees & Salaries ─────────────────────────
export async function saveEmployee(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const role_title = String(formData.get("role_title") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const monthly_salary = Math.max(0, Number(formData.get("monthly_salary")) || 0);
  if (!name || !role_title) return;

  if (id) {
    const { data: prev } = await supabase.from("employees").select("*").eq("id", id).maybeSingle();
    await supabase.from("employees").update({ name, role_title, phone, monthly_salary }).eq("id", id);
    await logAudit(supabase, me.id, "update_employee", "employees", id, prev, { name, role_title, monthly_salary });
  } else {
    const { data } = await supabase.from("employees").insert({ name, role_title, phone, monthly_salary }).select("id").single();
    await logAudit(supabase, me.id, "create_employee", "employees", data?.id ?? null, null, { name, monthly_salary });
  }
  revalidateAllExpenses();
}

export async function toggleEmployee(id: string, isActive: boolean) {
  const me = await requireAdmin();
  const supabase = await createClient();
  await supabase.from("employees").update({ is_active: !isActive }).eq("id", id);
  await logAudit(supabase, me.id, "toggle_employee", "employees", id, { is_active: isActive }, { is_active: !isActive });
  revalidateAllExpenses();
}

export async function saveSalaryRecord(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const employee_id = String(formData.get("employee_id") ?? "");
  const month = Number(formData.get("month"));
  const year = Number(formData.get("year"));
  const amount = Math.max(0, Number(formData.get("amount")) || 0);
  const payment_date = String(formData.get("payment_date") ?? "") || null;
  const payment_mode = String(formData.get("payment_mode") ?? "cash");
  const payment_status = String(formData.get("payment_status") ?? "pending") === "paid" ? "paid" : "pending";
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (id) {
    await supabase
      .from("employee_salary_records")
      .update({ amount, payment_date, payment_mode, payment_status, notes })
      .eq("id", id);
    await logAudit(supabase, me.id, "update_salary", "employee_salary_records", id, null, { amount, payment_status });
  } else if (employee_id && month && year) {
    const { data } = await supabase
      .from("employee_salary_records")
      .insert({ employee_id, month, year, amount, payment_date, payment_mode, payment_status, notes, recorded_by: me.id })
      .select("id")
      .single();
    await logAudit(supabase, me.id, "create_salary", "employee_salary_records", data?.id ?? null, null, { employee_id, month, year, amount });
  }
  revalidateAllExpenses();
}

export async function deleteSalaryRecord(id: string) {
  const me = await requireAdmin();
  const supabase = await createClient();
  await supabase.from("employee_salary_records").delete().eq("id", id);
  await logAudit(supabase, me.id, "delete_salary", "employee_salary_records", id, null, { deleted: true });
  revalidateAllExpenses();
}

// ───────────────────────── Expense Categories ─────────────────────────
export async function saveExpenseCategory(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const scope = String(formData.get("scope") ?? "both");
  const expense_type = String(formData.get("expense_type") ?? "fixed") === "quantity" ? "quantity" : "fixed";
  const unit_name = expense_type === "quantity" ? (String(formData.get("unit_name") ?? "").trim() || "Unit") : null;
  const defaultRateRaw = formData.get("default_rate");
  const default_rate = expense_type === "quantity" && defaultRateRaw !== null && String(defaultRateRaw).trim() !== ""
    ? Math.max(0, Number(defaultRateRaw) || 0)
    : null;
  if (!name || !["function", "monthly", "both"].includes(scope)) return;

  if (id) {
    const { data: prev } = await supabase.from("expense_categories").select("*").eq("id", id).maybeSingle();
    await supabase.from("expense_categories").update({ name, scope, expense_type, unit_name, default_rate }).eq("id", id);
    await logAudit(supabase, me.id, "update_category", "expense_categories", id, prev, { name, scope, expense_type, unit_name, default_rate });
  } else {
    const { data } = await supabase.from("expense_categories").insert({ name, scope, expense_type, unit_name, default_rate }).select("id").single();
    await logAudit(supabase, me.id, "create_category", "expense_categories", data?.id ?? null, null, { name, scope, expense_type, unit_name, default_rate });
  }
  revalidateAllExpenses();
}

export async function toggleExpenseCategory(id: string, isActive: boolean) {
  const me = await requireAdmin();
  const supabase = await createClient();
  await supabase.from("expense_categories").update({ is_active: !isActive }).eq("id", id);
  await logAudit(supabase, me.id, "toggle_category", "expense_categories", id, { is_active: isActive }, { is_active: !isActive });
  revalidateAllExpenses();
}

export async function deleteExpenseCategory(id: string) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const [fnCount, moCount] = await Promise.all([
    supabase.from("function_expenses").select("id", { count: "exact", head: true }).eq("category_id", id),
    supabase.from("monthly_expenses").select("id", { count: "exact", head: true }).eq("category_id", id),
  ]);

  if (((fnCount.count ?? 0) + (moCount.count ?? 0)) > 0) {
    await supabase.from("expense_categories").update({ deleted_at: new Date().toISOString(), is_active: false }).eq("id", id);
    await logAudit(supabase, me.id, "soft_delete_category", "expense_categories", id, null, { soft_deleted: true });
  } else {
    await supabase.from("expense_categories").delete().eq("id", id);
    await logAudit(supabase, me.id, "delete_category", "expense_categories", id, null, { deleted: true });
  }
  revalidateAllExpenses();
}


// ───────────────────────── Recurring Salary Management ─────────────────────────
export async function ensureRecurringSalaries(targetYear?: number, targetMonth?: number) {
  const supabase = await createClient();

  // Fast-path check: if current month already has records for all active employees, skip RPC
  if (!targetYear && !targetMonth) {
    const now = new Date();
    const curY = now.getFullYear();
    const curM = now.getMonth() + 1;
    const [empCnt, recCnt] = await Promise.all([
      supabase.from("employees").select("id", { count: "exact", head: true }).eq("is_active", true).is("deleted_at", null),
      supabase.from("employee_salary_records").select("id", { count: "exact", head: true }).eq("year", curY).eq("month", curM),
    ]);
    if (!empCnt.error && !recCnt.error && (empCnt.count ?? 0) > 0 && (recCnt.count ?? 0) >= (empCnt.count ?? 0)) {
      return;
    }
  }

  // Prefer DB-side atomic RPC if migration 0006 is applied
  const { error: rpcErr } = targetYear && targetMonth
    ? await supabase.rpc("generate_monthly_salaries", { target_year: targetYear, target_month: targetMonth })
    : await supabase.rpc("catchup_monthly_salaries");

  if (!rpcErr) return;

  // Fallback idempotent TypeScript catch-up (e.g., if RPC not yet deployed)
  const now = new Date();
  const curY = targetYear ?? now.getFullYear();
  const curM = targetMonth ?? now.getMonth() + 1;

  const { data: emps } = await supabase
    .from("employees")
    .select("id, monthly_salary, salary_due_day, payment_mode_preference, joining_date, created_at")
    .eq("is_active", true)
    .is("deleted_at", null);

  if (!emps?.length) return;

  const { data: existing } = await supabase
    .from("employee_salary_records")
    .select("employee_id, month, year")
    .eq("month", curM)
    .eq("year", curY);

  const existingSet = new Set((existing ?? []).map((r) => `${r.employee_id}:${r.year}:${r.month}`));

  const toInsert = emps
    .filter((e) => {
      if (existingSet.has(`${e.id}:${curY}:${curM}`)) return false;
      const joinStr = (e.joining_date ?? e.created_at ?? "").slice(0, 7);
      const targetStr = `${curY}-${String(curM).padStart(2, "0")}`;
      return !joinStr || joinStr <= targetStr;
    })
    .map((e) => {
      const day = Math.min(Math.max(Number(e.salary_due_day ?? 5), 1), 28);
      const dueDate = `${curY}-${String(curM).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      return {
        employee_id: e.id,
        month: curM,
        year: curY,
        amount: Number(e.monthly_salary || 0),
        due_date: dueDate,
        payment_mode: e.payment_mode_preference ?? "bank_transfer",
        payment_status: "pending",
      };
    });

  if (toInsert.length) {
    await supabase.from("employee_salary_records").insert(toInsert);
  }
}

export async function generateSalariesAction(month: number, year: number): Promise<{ ok: boolean; error?: string }> {
  const me = await requireAdmin();
  const supabase = await createClient();
  await ensureRecurringSalaries(year, month);
  await logAudit(supabase, me.id, "generate_monthly_salaries", "employee_salary_records", null, null, { month, year });
  revalidateAllExpenses();
  return { ok: true };
}

export async function saveRecurringEmployee(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const me = await requireAdmin();
  const supabase = await createClient();

  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const role_title = String(formData.get("role_title") ?? "").trim();
  const department = String(formData.get("department") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const monthly_salary = Math.max(0, Number(formData.get("monthly_salary")) || 0);
  const salary_due_day = Math.min(28, Math.max(1, Number(formData.get("salary_due_day")) || 5));
  const payment_mode_preference = String(formData.get("payment_mode_preference") ?? "bank_transfer");
  const joining_date = String(formData.get("joining_date") ?? "") || new Date().toISOString().slice(0, 10);
  const is_active = String(formData.get("is_active") ?? "true") !== "false";
  const effective_from = String(formData.get("effective_from") ?? "current_month");

  if (!name || !role_title) {
    return { ok: false, error: "Employee name and designation are required." };
  }

  if (id) {
    const { data: prev } = await supabase.from("employees").select("*").eq("id", id).maybeSingle();
    const { error } = await supabase
      .from("employees")
      .update({
        name,
        role_title,
        department,
        phone,
        monthly_salary,
        salary_due_day,
        payment_mode_preference,
        joining_date,
        is_active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) return { ok: false, error: error.message };

    // If salary amount changed, update only eligible UNPAID (pending) salary records
    const prevSalary = Number(prev?.monthly_salary ?? monthly_salary);
    if (prev && prevSalary !== monthly_salary) {
      const now = new Date();
      const curY = now.getFullYear();
      const curM = now.getMonth() + 1;

      const { data: pendingRows } = await supabase
        .from("employee_salary_records")
        .select("id, month, year")
        .eq("employee_id", id)
        .eq("payment_status", "pending");

      const eligibleIds = (pendingRows ?? [])
        .filter((r) => {
          if (effective_from === "next_month") {
            return r.year > curY || (r.year === curY && r.month > curM);
          }
          return r.year > curY || (r.year === curY && r.month >= curM);
        })
        .map((r) => r.id);

      if (eligibleIds.length) {
        await supabase
          .from("employee_salary_records")
          .update({ amount: monthly_salary, updated_at: new Date().toISOString() })
          .in("id", eligibleIds);
      }

      await logAudit(
        supabase,
        me.id,
        "salary_amount_changed",
        "employees",
        id,
        { monthly_salary: prevSalary },
        { monthly_salary, effective_from, updated_pending_records: eligibleIds.length },
      );
    } else {
      await logAudit(supabase, me.id, "update_employee", "employees", id, prev, { name, role_title, monthly_salary, salary_due_day, is_active });
    }
  } else {
    const { data: ins, error } = await supabase
      .from("employees")
      .insert({
        name,
        role_title,
        department,
        phone,
        monthly_salary,
        salary_due_day,
        payment_mode_preference,
        joining_date,
        is_active,
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };

    await logAudit(supabase, me.id, "create_employee", "employees", ins?.id ?? null, null, { name, role_title, monthly_salary, salary_due_day });
    if (is_active) {
      await ensureRecurringSalaries();
    }
  }

  revalidateAllExpenses();
  return { ok: true };
}

export async function removeOrDeactivateEmployee(id: string): Promise<{ ok: boolean; mode?: "deleted" | "deactivated"; error?: string }> {
  const me = await requireAdmin();
  const supabase = await createClient();

  const { count } = await supabase
    .from("employee_salary_records")
    .select("id", { count: "exact", head: true })
    .eq("employee_id", id);

  if ((count ?? 0) > 0) {
    const { error } = await supabase
      .from("employees")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
    await logAudit(supabase, me.id, "deactivate_employee", "employees", id, { is_active: true }, { is_active: false, reason: "has_salary_history" });
    revalidateAllExpenses();
    return { ok: true, mode: "deactivated" };
  }

  const { error } = await supabase.from("employees").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  await logAudit(supabase, me.id, "delete_employee", "employees", id, null, { deleted: true });
  revalidateAllExpenses();
  return { ok: true, mode: "deleted" };
}

export async function markSalaryPaid(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const me = await requireAdmin();
  const supabase = await createClient();

  const record_id = String(formData.get("record_id") ?? "");
  const payment_date = String(formData.get("payment_date") ?? "") || new Date().toISOString().slice(0, 10);
  const payment_mode = String(formData.get("payment_mode") ?? "bank_transfer");
  const transaction_reference = String(formData.get("transaction_reference") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!record_id) return { ok: false, error: "Missing salary record ID." };

  const { data: prev } = await supabase.from("employee_salary_records").select("*").eq("id", record_id).maybeSingle();
  if (!prev) return { ok: false, error: "Salary record not found." };

  const { error } = await supabase
    .from("employee_salary_records")
    .update({
      payment_status: "paid",
      payment_date,
      payment_mode,
      transaction_reference,
      notes,
      recorded_by: me.id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", record_id);

  if (error) return { ok: false, error: error.message };

  await logAudit(
    supabase,
    me.id,
    "mark_salary_paid",
    "employee_salary_records",
    record_id,
    { payment_status: prev.payment_status },
    { payment_status: "paid", payment_date, payment_mode, transaction_reference, amount: prev.amount },
  );

  revalidateAllExpenses();
  return { ok: true };
}


// ───────────────────────── Consolidated Function Expenses ─────────────────────────
export type ConsolidatedExpenseItemInput = {
  category_id: string;
  category_name: string;
  expense_type: "fixed" | "quantity";
  team_id?: string | null;
  team_name_snapshot?: string | null;
  assigned_to_name?: string | null;
  description?: string | null;
  quantity?: number | null;
  unit_name?: string | null;
  unit_rate?: number | null;
  amount: number;
  payment_mode?: string;
  payment_status: "paid" | "pending";
  notes?: string | null;
};

export async function saveConsolidatedFunctionExpenses(payload: {
  booking_id: string;
  payment_date: string;
  payment_mode?: string;
  statement_notes?: string;
  items: ConsolidatedExpenseItemInput[];
}): Promise<{ ok: boolean; error?: string }> {
  const me = await requireAdmin();
  const supabase = await createClient();

  if (!payload.booking_id) {
    return { ok: false, error: "Select a booking first." };
  }

  const { data: closure } = await supabase
    .from("function_expense_closures")
    .select("is_closed")
    .eq("booking_id", payload.booking_id)
    .maybeSingle();

  if (closure?.is_closed) {
    return { ok: false, error: "This function's expense statement is closed. Reopen it with a reason before editing." };
  }

  // Snapshot previous entries for audit trail
  const { data: prevRows } = await supabase
    .from("function_expenses")
    .select("id, category_name, assigned_to_name, quantity, unit_rate, amount, payment_status")
    .eq("booking_id", payload.booking_id)
    .is("deleted_at", null);

  const validItems = payload.items
    .map((item) => {
      const amt =
        item.expense_type === "quantity" && (item.quantity ?? 0) > 0 && (item.unit_rate ?? 0) >= 0
          ? Number(((item.quantity ?? 0) * (item.unit_rate ?? 0)).toFixed(2))
          : Math.max(0, Number(item.amount) || 0);
      return { ...item, amount: amt };
    })
    .filter((item) => item.amount > 0);

  // Soft-delete previous line items for this booking so audit history is preserved, then insert consolidated snapshot
  const nowIso = new Date().toISOString();
  await supabase
    .from("function_expenses")
    .update({ deleted_at: nowIso, updated_at: nowIso })
    .eq("booking_id", payload.booking_id)
    .is("deleted_at", null);

  if (validItems.length > 0) {
    const insertRows = validItems.map((item) => ({
      booking_id: payload.booking_id,
      category_id: item.category_id || null,
      team_id: item.team_id || null,
      team_name_snapshot: item.team_name_snapshot || null,
      category_name: item.category_name,
      assigned_to_name: item.assigned_to_name?.trim() || null,
      description: item.description?.trim() || null,
      quantity: item.expense_type === "quantity" ? item.quantity ?? null : null,
      unit_name: item.expense_type === "quantity" ? item.unit_name ?? null : null,
      unit_rate: item.expense_type === "quantity" ? item.unit_rate ?? null : null,
      amount: item.amount,
      payment_mode: item.payment_mode || payload.payment_mode || "cash",
      payment_date: payload.payment_date || nowIso.slice(0, 10),
      payment_status: item.payment_status === "pending" ? "pending" : "paid",
      notes: item.notes?.trim() || null,
      recorded_by: me.id,
    }));

    const { error: insErr } = await supabase.from("function_expenses").insert(insertRows);
    if (insErr) return { ok: false, error: insErr.message };
  }

  const totalAmount = validItems.reduce((s, i) => s + i.amount, 0);
  const paidAmount = validItems.filter((i) => i.payment_status === "paid").reduce((s, i) => s + i.amount, 0);
  const pendingAmount = Math.max(totalAmount - paidAmount, 0);

  // Upsert consolidated statement summary (ignore error if migration 0008 not yet applied)
  await supabase.from("function_expense_statements").upsert(
    {
      booking_id: payload.booking_id,
      total_amount: totalAmount,
      paid_amount: paidAmount,
      pending_amount: pendingAmount,
      notes: payload.statement_notes?.trim() || null,
      updated_by: me.id,
      updated_at: nowIso,
    },
    { onConflict: "booking_id" },
  );

  await logAudit(
    supabase,
    me.id,
    "save_consolidated_function_expenses",
    "function_expenses",
    payload.booking_id,
    prevRows ?? [],
    validItems.map((i) => ({ category: i.category_name, amount: i.amount, status: i.payment_status })),
  );

  revalidateAllExpenses();
  return { ok: true };
}
