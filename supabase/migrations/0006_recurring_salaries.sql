-- 0006: Recurring Salary Management & Event-Synced Expenses
-- Safe, additive migration preserving all existing tables, bookings, and records.

-- 1. Extend employees with salary configuration fields
alter table employees add column if not exists department text;
alter table employees add column if not exists salary_due_day int not null default 5;
alter table employees add column if not exists payment_mode_preference payment_mode not null default 'bank_transfer';
alter table employees add column if not exists joining_date date not null default current_date;
alter table employees add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'employees_salary_due_day_check'
  ) then
    alter table employees add constraint employees_salary_due_day_check check (salary_due_day between 1 and 28);
  end if;
end $$;

-- 2. Extend employee_salary_records with due_date, transaction_reference, updated_at
alter table employee_salary_records add column if not exists due_date date;
alter table employee_salary_records add column if not exists transaction_reference text;
alter table employee_salary_records add column if not exists updated_at timestamptz not null default now();

-- Backfill due_date for any existing rows that don't have it
update employee_salary_records esr
set due_date = make_date(esr.year, esr.month, least(coalesce(e.salary_due_day, 5), 28))
from employees e
where esr.employee_id = e.id and esr.due_date is null;

-- 3. Prevent duplicate salary records per employee + month + year
create unique index if not exists idx_employee_salary_unique_ym
  on employee_salary_records (employee_id, month, year);

-- 4. Automatic monthly salary generation function (idempotent, preserves paid & existing records)
create or replace function generate_monthly_salaries(
  target_year int default extract(year from current_date)::int,
  target_month int default extract(month from current_date)::int
)
returns int
language plpgsql
security definer
as $$
declare
  inserted_count int := 0;
begin
  insert into employee_salary_records (
    employee_id,
    month,
    year,
    amount,
    due_date,
    payment_mode,
    payment_status
  )
  select
    e.id,
    target_month,
    target_year,
    e.monthly_salary,
    make_date(target_year, target_month, least(coalesce(e.salary_due_day, 5), 28)),
    coalesce(e.payment_mode_preference, 'bank_transfer'::payment_mode),
    'pending'
  from employees e
  where e.is_active = true
    and e.deleted_at is null
    and date_trunc('month', coalesce(e.joining_date, e.created_at::date)) <= make_date(target_year, target_month, 1)
  on conflict (employee_id, month, year) do nothing;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

-- 5. Catch-up function for any missed months up to current month
create or replace function catchup_monthly_salaries()
returns int
language plpgsql
security definer
as $$
declare
  cur_date date := date_trunc('month', current_date)::date;
  start_date date;
  iter_date date;
  total_inserted int := 0;
  batch_count int := 0;
begin
  select coalesce(
    least(
      date_trunc('month', min(coalesce(joining_date, created_at::date)))::date,
      cur_date
    ),
    cur_date
  )
  into start_date
  from employees
  where is_active = true and deleted_at is null;

  -- Cap catch-up window to 12 months back for safety
  if start_date < (cur_date - interval '12 months')::date then
    start_date := (cur_date - interval '12 months')::date;
  end if;

  iter_date := start_date;
  while iter_date <= cur_date loop
    select generate_monthly_salaries(
      extract(year from iter_date)::int,
      extract(month from iter_date)::int
    ) into batch_count;
    total_inserted := total_inserted + coalesce(batch_count, 0);
    iter_date := (iter_date + interval '1 month')::date;
  end loop;

  return total_inserted;
end;
$$;

-- 6. Optional pg_cron schedule (runs on 1st of every month at 00:05 if pg_cron is enabled)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'sms_party_hall_monthly_salaries',
      '5 0 1 * *',
      'select public.catchup_monthly_salaries();'
    );
  end if;
exception when others then
  -- pg_cron not available on this plan; backend catchup_monthly_salaries() handles it automatically
  null;
end $$;

-- 7. Reload PostgREST schema cache so API routes see new tables/columns immediately
notify pgrst, 'reload schema';
