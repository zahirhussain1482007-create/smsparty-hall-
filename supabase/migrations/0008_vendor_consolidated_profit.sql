-- 0008: Vendor Payment History, Consolidated Function Expense Statements & Profit Reporting
-- Safe, additive migration preserving all existing bookings, vendors, agreements, and payments.

-- 1. Multi-instalment vendor payment & commission collection history
create table if not exists vendor_payment_transactions (
  id uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references vendor_agreements(id) on delete cascade,
  vendor_id uuid not null references vendors(id),
  booking_id uuid not null references bookings(id),
  kind text not null check (kind in ('vendor_payment', 'commission_receipt')),
  amount numeric(12,2) not null check (amount > 0),
  payment_date date not null default current_date,
  payment_mode payment_mode not null default 'upi',
  transaction_reference text,
  notes text,
  recorded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_vendor_pay_txns_agreement on vendor_payment_transactions (agreement_id);
create index if not exists idx_vendor_pay_txns_vendor on vendor_payment_transactions (vendor_id);

alter table vendor_payment_transactions enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where tablename = 'vendor_payment_transactions' and policyname = 'admin_only_vendor_payment_txns'
  ) then
    create policy admin_only_vendor_payment_txns on vendor_payment_transactions
      for all using (is_admin()) with check (is_admin());
  end if;
end $$;

-- 2. Consolidated Function Expense Statements (one statement per booking; line items in function_expenses)
create table if not exists function_expense_statements (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references bookings(id),
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0),
  pending_amount numeric(12,2) not null default 0 check (pending_amount >= 0),
  notes text,
  updated_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table function_expense_statements enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where tablename = 'function_expense_statements' and policyname = 'admin_only_fn_exp_statements'
  ) then
    create policy admin_only_fn_exp_statements on function_expense_statements
      for all using (is_admin()) with check (is_admin());
  end if;
end $$;

grant select, insert, update, delete on vendor_payment_transactions to authenticated;
grant select, insert, update, delete on function_expense_statements to authenticated;

-- 3. Reload PostgREST schema cache
notify pgrst, 'reload schema';
