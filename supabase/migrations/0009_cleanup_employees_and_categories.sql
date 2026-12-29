-- 0009: Remove seeded employees data and remove Laptop Operator, Garbage Management, and Other Function Expenses

-- 1. Remove all existing employee salary records & employees so Admin can add fresh data
delete from employee_salary_records;
delete from employees;

-- 2. Remove Laptop Operator, Garbage Management, and Other Function Expenses from categories
-- (Soft-delete if referenced by historical expenses; hard-delete if unused)
update expense_categories
set deleted_at = now(), is_active = false
where name in ('Laptop Operator', 'Garbage Management', 'Other Function Expenses', 'Other Expenses')
  and (
    exists (select 1 from function_expenses fe where fe.category_id = expense_categories.id)
    or exists (select 1 from monthly_expenses me where me.category_id = expense_categories.id)
  );

delete from expense_categories
where name in ('Laptop Operator', 'Garbage Management', 'Other Function Expenses', 'Other Expenses')
  and deleted_at is null;

-- 3. Remove Laptop Operator and Garbage Management Team from teams
update expense_teams
set deleted_at = now(), is_active = false
where name in ('Laptop Operator', 'Garbage Management Team', 'Garbage Management')
  and exists (select 1 from function_expenses fe where fe.team_id = expense_teams.id);

delete from expense_teams
where name in ('Laptop Operator', 'Garbage Management Team', 'Garbage Management')
  and deleted_at is null;

notify pgrst, 'reload schema';
