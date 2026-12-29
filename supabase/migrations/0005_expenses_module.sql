-- 0005: Admin-Only Expense Management Module
-- Safe, additive migration preserving all existing tables and records.

-- 1. Expense Categories (Function / Monthly / Both)
create table if not exists expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  scope text not null default 'both' check (scope in ('function','monthly','both')),
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

insert into expense_categories (name, scope) values
  ('Cleaning Team', 'function'),
  ('Garbage Management', 'function'),
  ('Laptop Operator', 'function'),
  ('Manager', 'function'),
  ('Party Expenses', 'function'),
  ('Manager Salary', 'monthly'),
  ('Housekeeping Salary', 'monthly'),
  ('Electricity Bill', 'monthly'),
  ('Janu', 'monthly'),
  ('Other Expenses', 'both')
on conflict (name) do nothing;

-- 2. Expense Teams & Members
create table if not exists expense_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  contact_details text,
  default_notes text,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

insert into expense_teams (name) values
  ('Cleaning Team'),
  ('Garbage Management Team'),
  ('Laptop Operator'),
  ('Manager'),
  ('Housekeeping Team')
on conflict (name) do nothing;

create table if not exists expense_team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references expense_teams(id) on delete cascade,
  name text not null,
  phone text,
  role_label text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Employees & Salary Records
create table if not exists employees (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role_title text not null,
  phone text,
  monthly_salary numeric(12,2) not null default 0 check (monthly_salary >= 0),
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

insert into employees (name, role_title, monthly_salary)
select * from (values
  ('Manager', 'Manager', 15000::numeric),
  ('Housekeeping', 'Housekeeping', 10000::numeric),
  ('Janu', 'Staff', 8000::numeric)
) as v(name, role_title, monthly_salary)
where not exists (select 1 from employees);

create table if not exists employee_salary_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id),
  month int not null check (month between 1 and 12),
  year int not null check (year between 2020 and 2100),
  amount numeric(12,2) not null check (amount >= 0),
  payment_date date,
  payment_mode payment_mode not null default 'cash',
  payment_status text not null default 'pending' check (payment_status in ('paid','pending')),
  notes text,
  recorded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- 4. Function Expenses (linked to existing bookings)
create table if not exists function_expenses (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id),
  category_id uuid references expense_categories(id),
  team_id uuid references expense_teams(id),
  category_name text not null,
  assigned_to_name text,
  description text,
  amount numeric(12,2) not null check (amount >= 0),
  payment_mode payment_mode not null default 'cash',
  payment_date date not null default current_date,
  payment_status text not null default 'paid' check (payment_status in ('paid','pending')),
  notes text,
  proof_path text,
  recorded_by uuid references profiles(id),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_fn_exp_booking on function_expenses (booking_id) where deleted_at is null;

-- 5. Function Expense Statement Closures
create table if not exists function_expense_closures (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references bookings(id),
  is_closed boolean not null default true,
  closed_by uuid references profiles(id),
  closed_at timestamptz default now(),
  reopened_by uuid references profiles(id),
  reopened_at timestamptz,
  reopen_reason text,
  notes text
);

-- 6. Monthly Expenses (Salaries, Electricity, Recurring)
create table if not exists monthly_expenses (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references expense_categories(id),
  category_name text not null,
  payee_name text not null,
  month int not null check (month between 1 and 12),
  year int not null check (year between 2020 and 2100),
  amount numeric(12,2) not null check (amount >= 0),
  payment_date date,
  payment_mode payment_mode not null default 'cash',
  payment_status text not null default 'pending' check (payment_status in ('paid','pending')),
  billing_period text,
  bill_number text,
  due_date date,
  notes text,
  proof_path text,
  recorded_by uuid references profiles(id),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_mo_exp_ym on monthly_expenses (year, month) where deleted_at is null;

-- 7. Expense Audit Logs
create table if not exists expense_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles(id),
  action text not null,
  entity_table text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

-- 8. Admin-Only RLS on ALL Expense Tables
do $$ declare t text; begin
  foreach t in array array[
    'expense_categories','expense_teams','expense_team_members',
    'employees','employee_salary_records','function_expenses',
    'function_expense_closures','monthly_expenses','expense_audit_logs'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists admin_only on %I', t);
    execute format('create policy admin_only on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

grant select, insert, update, delete on
  expense_categories, expense_teams, expense_team_members,
  employees, employee_salary_records, function_expenses,
  function_expense_closures, monthly_expenses, expense_audit_logs
  to authenticated;
grant all on
  expense_categories, expense_teams, expense_team_members,
  employees, employee_salary_records, function_expenses,
  function_expense_closures, monthly_expenses, expense_audit_logs
  to service_role;
grant usage, select on sequence expense_audit_logs_id_seq to authenticated, service_role;

-- 9. Private Storage Bucket for Expense Receipts / Proofs (Admin-only)
insert into storage.buckets (id, name, public)
values ('expense-proofs', 'expense-proofs', false)
on conflict (id) do nothing;

drop policy if exists admin_expense_proofs on storage.objects;
create policy admin_expense_proofs on storage.objects
  for all to authenticated
  using (bucket_id = 'expense-proofs' and is_admin())
  with check (bucket_id = 'expense-proofs' and is_admin());
