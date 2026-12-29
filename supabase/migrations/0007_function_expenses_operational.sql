-- 0007: Function Expenses Operational Management
-- Safe, additive migration extending expense_categories, expense_teams, and function_expenses.

-- 1. Extend expense_categories for fixed vs quantity-based expenses
alter table expense_categories add column if not exists expense_type text not null default 'fixed';
alter table expense_categories add column if not exists unit_name text;
alter table expense_categories add column if not exists default_rate numeric(12,2);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'expense_categories_type_check'
  ) then
    alter table expense_categories add constraint expense_categories_type_check check (expense_type in ('fixed','quantity'));
  end if;
end $$;

-- Seed / update initial Function Expense categories
insert into expense_categories (name, scope, expense_type, unit_name, default_rate) values
  ('Cleaning Team', 'function', 'fixed', null, null),
  ('Garbage Bags Disposal', 'function', 'quantity', 'Bag', 50.00),
  ('Lift Operator', 'function', 'fixed', null, null),
  ('Manager Function Allowance', 'function', 'fixed', null, null),
  ('Parking Watchman', 'function', 'fixed', null, null),
  ('Other Function Expenses', 'function', 'fixed', null, null)
on conflict (name) do update set
  expense_type = excluded.expense_type,
  unit_name = coalesce(expense_categories.unit_name, excluded.unit_name),
  default_rate = coalesce(expense_categories.default_rate, excluded.default_rate);

-- 2. Extend expense_teams with team_head & category_id
alter table expense_teams add column if not exists team_head text;
alter table expense_teams add column if not exists category_id uuid references expense_categories(id);

insert into expense_teams (name, team_head, default_notes) values
  ('Cleaning Team A', null, 'Primary hall & dining cleaning crew'),
  ('Cleaning Team B', null, 'Secondary / multi-floor cleaning crew'),
  ('Cleaning Team C', null, 'Additional / late-night cleaning crew')
on conflict (name) do nothing;

-- Link Cleaning Teams to Cleaning Team category if unset
update expense_teams
set category_id = (select id from expense_categories where name = 'Cleaning Team' limit 1)
where category_id is null and name ilike '%cleaning%';

-- 3. Extend function_expenses with quantity, unit_name, unit_rate, and team_name_snapshot
alter table function_expenses add column if not exists quantity numeric(12,2);
alter table function_expenses add column if not exists unit_name text;
alter table function_expenses add column if not exists unit_rate numeric(12,2);
alter table function_expenses add column if not exists team_name_snapshot text;

-- 4. Reload PostgREST schema cache
notify pgrst, 'reload schema';
