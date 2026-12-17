-- SMS Party Hall – core schema (Phases 1-7 data model)
-- Run in Supabase SQL editor or via `supabase db push`.
-- No seed/demo data is inserted here except the single bootstrap settings row.

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ───────────────────────── Enums ─────────────────────────
create type user_role as enum ('admin','employee','vendor');
create type enquiry_status as enum ('new','visited','follow_up','interested','negotiation','converted','lost','cancelled');
create type task_status as enum ('open','in_progress','completed','cancelled');
create type task_priority as enum ('low','medium','high','urgent');
create type booking_status as enum ('provisional','confirmed','completed','cancelled');
create type payment_kind as enum ('advance','subsequent','final','refund','adjustment');
create type payment_mode as enum ('cash','upi','card','bank_transfer','cheque','other');
create type commission_type as enum ('percentage','fixed','none');
create type commission_status as enum ('not_agreed','agreed','pending','partially_received','received','disputed','cancelled');
create type vendor_category as enum ('decoration','photography','videography','catering','sound_lighting','other');

-- ───────────────────────── Helpers ─────────────────────────
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ───────────────────────── Profiles ─────────────────────────
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  role user_role not null default 'employee',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_profiles_upd before update on profiles for each row execute function set_updated_at();

-- New auth users become inactive employees until an admin activates them.
-- The role is NEVER taken from client-supplied metadata.
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, role, is_active)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), 'employee',
          not exists (select 1 from profiles)); -- first user bootstraps as active
  if not exists (select 1 from profiles where id <> new.id) then
    update profiles set role = 'admin' where id = new.id; -- first user = admin
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create or replace function current_role_name() returns user_role language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and is_active
$$;
create or replace function is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(current_role_name() in ('admin','employee'), false)
$$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(current_role_name() = 'admin', false)
$$;

-- ───────────────────────── Settings ─────────────────────────
create table app_settings (
  id boolean primary key default true check (id),
  hold_expiry_hours int not null default 48 check (hold_expiry_hours > 0),
  setup_buffer_minutes int not null default 60 check (setup_buffer_minutes >= 0),
  cleanup_buffer_minutes int not null default 60 check (cleanup_buffer_minutes >= 0),
  receipt_prefix text not null default 'SMS-RC',
  updated_at timestamptz not null default now()
);
insert into app_settings default values on conflict do nothing;

-- ───────────────────────── Halls & packages ─────────────────────────
create table halls (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  capacity int check (capacity > 0),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  base_price numeric(12,2) check (base_price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ───────────────────────── Customers & enquiries ─────────────────────────
create table customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,               -- normalised digits (see normalise_phone)
  email text,
  address text,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
-- Phone is indexed (not unique): matching is an employee-controlled workflow.
create index idx_customers_phone on customers (phone) where deleted_at is null;
create index idx_customers_name on customers using gin (to_tsvector('simple', full_name));
create trigger trg_customers_upd before update on customers for each row execute function set_updated_at();

create or replace function normalise_phone(p text) returns text language sql immutable as $$
  select right(regexp_replace(coalesce(p,''), '\D', '', 'g'), 10)
$$;

create table enquiries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id),
  event_type text not null,
  event_date date,
  hall_id uuid references halls(id),
  guest_count int check (guest_count > 0),
  requirements text,
  estimated_budget numeric(12,2) check (estimated_budget >= 0),
  assigned_to uuid references profiles(id),
  source text not null default 'walk_in',
  status enquiry_status not null default 'new',
  next_follow_up_at timestamptz,
  created_by uuid references profiles(id),         -- null for public website submissions
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index idx_enq_customer on enquiries (customer_id);
create index idx_enq_status on enquiries (status) where deleted_at is null;
create index idx_enq_assigned on enquiries (assigned_to) where deleted_at is null;
create index idx_enq_created on enquiries (created_at desc);
create trigger trg_enq_upd before update on enquiries for each row execute function set_updated_at();

create table enquiry_notes (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references enquiries(id) on delete cascade,
  customer_id uuid not null references customers(id),
  author_id uuid references profiles(id),
  body text not null check (length(trim(body)) > 0),
  kind text not null default 'note',   -- note | status_change | follow_up
  created_at timestamptz not null default now()
);
create index idx_enq_notes_enq on enquiry_notes (enquiry_id, created_at desc);

-- ───────────────────────── Tasks (separate from enquiry status) ─────────────────────────
create table tasks (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references customers(id),
  enquiry_id uuid references enquiries(id),
  title text not null,
  description text,
  assigned_to uuid not null references profiles(id),
  due_at timestamptz not null,
  priority task_priority not null default 'medium',
  status task_status not null default 'open',
  completed_at timestamptz,
  completion_notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_tasks_assignee_due on tasks (assigned_to, due_at) where status in ('open','in_progress');
create trigger trg_tasks_upd before update on tasks for each row execute function set_updated_at();

create table task_checklists (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  label text not null,
  position int not null default 0,
  is_done boolean not null default false,
  done_at timestamptz,
  done_by uuid references profiles(id)
);
create index idx_checklist_task on task_checklists (task_id);

-- ───────────────────────── Bookings (conflict-proof) ─────────────────────────
create table bookings (
  id uuid primary key default gen_random_uuid(),
  booking_no bigint generated always as identity,
  customer_id uuid not null references customers(id),
  enquiry_id uuid references enquiries(id),
  hall_id uuid not null references halls(id),
  event_category text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  setup_buffer_minutes int not null default 0 check (setup_buffer_minutes >= 0),
  cleanup_buffer_minutes int not null default 0 check (cleanup_buffer_minutes >= 0),
  block_start timestamptz not null,
  block_end timestamptz not null,
  guest_count int check (guest_count > 0),
  package_id uuid references packages(id),
  total_amount numeric(12,2) not null check (total_amount >= 0),
  status booking_status not null default 'provisional',
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (end_at > start_at),
  -- DB-level guarantee: no two confirmed bookings of one hall overlap (buffers included).
  constraint no_confirmed_overlap exclude using gist (
    hall_id with =, tstzrange(block_start, block_end) with &&
  ) where (status = 'confirmed' and deleted_at is null)
);
create index idx_bookings_hall_time on bookings (hall_id, start_at);
create index idx_bookings_customer on bookings (customer_id);
create trigger trg_bookings_upd before update on bookings for each row execute function set_updated_at();

create or replace function bookings_set_block() returns trigger language plpgsql as $$
begin
  new.block_start := new.start_at - make_interval(mins => new.setup_buffer_minutes);
  new.block_end   := new.end_at   + make_interval(mins => new.cleanup_buffer_minutes);
  return new;
end $$;
create trigger trg_bookings_block before insert or update of start_at,end_at,setup_buffer_minutes,cleanup_buffer_minutes
  on bookings for each row execute function bookings_set_block();

create table booking_holds (
  id uuid primary key default gen_random_uuid(),
  hall_id uuid not null references halls(id),
  enquiry_id uuid references enquiries(id),
  customer_id uuid references customers(id),
  start_at timestamptz not null,
  end_at timestamptz not null,
  expires_at timestamptz not null,
  released_at timestamptz,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  check (end_at > start_at)
);
create index idx_holds_active on booking_holds (hall_id, start_at) where released_at is null;

-- Confirming a booking must not collide with another party's live hold.
create or replace function bookings_check_holds() returns trigger language plpgsql as $$
begin
  if new.status = 'confirmed' and new.deleted_at is null and exists (
    select 1 from booking_holds h
    where h.hall_id = new.hall_id and h.released_at is null and h.expires_at > now()
      and (h.customer_id is distinct from new.customer_id)
      and tstzrange(h.start_at, h.end_at) && tstzrange(new.block_start, new.block_end)
  ) then
    raise exception 'Hall is under a temporary hold for this time slot' using errcode = '23P01';
  end if;
  return new;
end $$;
create trigger trg_bookings_holds before insert or update on bookings for each row execute function bookings_check_holds();

-- ───────────────────────── Payments (ledger) ─────────────────────────
create table payments (
  id uuid primary key default gen_random_uuid(),
  txn_no bigint generated always as identity,
  booking_id uuid not null references bookings(id),
  customer_id uuid not null references customers(id),
  kind payment_kind not null,
  amount numeric(12,2) not null check (amount > 0),   -- always positive; kind decides sign
  mode payment_mode not null,
  txn_date date not null default current_date,
  reference text,
  recorded_by uuid not null references profiles(id),
  notes text,
  created_at timestamptz not null default now()
);
create index idx_payments_booking on payments (booking_id);
-- Ledger is append-only: corrections are made with refund/adjustment rows.
create or replace function block_ledger_mutation() returns trigger language plpgsql as $$
begin raise exception 'Ledger rows are immutable; record a refund or adjustment instead'; end $$;
create trigger trg_payments_immutable before update or delete on payments for each row execute function block_ledger_mutation();

-- Adjustments: stored positive; this table-level convention treats 'adjustment' as a credit
-- to the customer account unless notes say otherwise. Use refund for money returned.
create or replace view booking_balances as
select b.id as booking_id, b.total_amount,
  coalesce(sum(case when p.kind in ('advance','subsequent','final','adjustment') then p.amount
                    when p.kind = 'refund' then -p.amount end), 0)::numeric(12,2) as net_received,
  (b.total_amount - coalesce(sum(case when p.kind in ('advance','subsequent','final','adjustment') then p.amount
                                      when p.kind = 'refund' then -p.amount end), 0))::numeric(12,2) as pending_balance
from bookings b left join payments p on p.booking_id = b.id
where b.deleted_at is null
group by b.id;
alter view booking_balances set (security_invoker = true);

create table receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique,
  payment_id uuid not null unique references payments(id),
  booking_id uuid not null references bookings(id),
  total_amount numeric(12,2) not null,
  previous_received numeric(12,2) not null,
  this_payment numeric(12,2) not null,
  remaining_balance numeric(12,2) not null,
  issued_by uuid not null references profiles(id),
  issued_at timestamptz not null default now()
);
create sequence receipt_seq;

-- Atomic payment + receipt. Overpayment is rejected. Row lock serialises concurrent payments.
create or replace function record_payment(
  p_booking uuid, p_kind payment_kind, p_amount numeric, p_mode payment_mode,
  p_txn_date date, p_reference text, p_notes text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_b bookings%rowtype; v_prev numeric; v_pay uuid; v_after numeric; v_prefix text;
begin
  if not is_staff() then raise exception 'Not authorised'; end if;
  select * into v_b from bookings where id = p_booking and deleted_at is null for update;
  if not found then raise exception 'Booking not found'; end if;
  if v_b.status = 'cancelled' and p_kind <> 'refund' then raise exception 'Booking is cancelled'; end if;
  select net_received into v_prev from booking_balances where booking_id = p_booking;
  if p_kind in ('advance','subsequent','final') and v_prev + p_amount > v_b.total_amount then
    raise exception 'Payment exceeds pending balance';
  end if;
  if p_kind = 'refund' and p_amount > v_prev then raise exception 'Refund exceeds net received'; end if;

  insert into payments (booking_id, customer_id, kind, amount, mode, txn_date, reference, recorded_by, notes)
  values (p_booking, v_b.customer_id, p_kind, p_amount, p_mode, coalesce(p_txn_date, current_date), p_reference, auth.uid(), p_notes)
  returning id into v_pay;

  if p_kind in ('advance','subsequent','final') then
    v_after := v_prev + p_amount;
    select receipt_prefix into v_prefix from app_settings;
    insert into receipts (receipt_no, payment_id, booking_id, total_amount, previous_received, this_payment, remaining_balance, issued_by)
    values (v_prefix || '-' || to_char(now(),'YYYY') || '-' || lpad(nextval('receipt_seq')::text, 5, '0'),
            v_pay, p_booking, v_b.total_amount, v_prev, p_amount, v_b.total_amount - v_after, auth.uid());
  end if;
  return v_pay;
end $$;

-- ───────────────────────── Vendors & commissions ─────────────────────────
create table vendors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references profiles(id),     -- links vendor portal login
  name text not null,
  contact_person text,
  phone text,
  email text,
  address text,
  category vendor_category not null,
  commission_type commission_type not null default 'none',
  commission_agreement text,
  commission_rate numeric(5,2) check (commission_rate between 0 and 100),
  commission_fixed numeric(12,2) check (commission_fixed >= 0),
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table vendor_services (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors(id) on delete cascade,
  category vendor_category not null,
  description text
);
create table vendor_referrals (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id),
  customer_id uuid not null references customers(id),
  vendor_id uuid not null references vendors(id),
  category vendor_category not null,
  referred_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create table vendor_assignments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id),
  vendor_id uuid not null references vendors(id),
  requirements text,
  progress text not null default 'assigned' check (progress in ('assigned','accepted','in_progress','completed')),
  progress_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (booking_id, vendor_id)
);
create table vendor_commissions (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid not null unique references vendor_referrals(id),
  deal_amount numeric(12,2) check (deal_amount >= 0),     -- only when verified
  commission_type commission_type not null default 'none',
  agreed_rate numeric(5,2) check (agreed_rate between 0 and 100),
  agreed_fixed numeric(12,2) check (agreed_fixed >= 0),
  expected_amount numeric(12,2) check (expected_amount >= 0),
  status commission_status not null default 'not_agreed',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table vendor_commission_payments (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references vendor_commissions(id),
  amount numeric(12,2) not null check (amount > 0),
  received_on date not null default current_date,
  mode payment_mode not null,
  reference text,
  recorded_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);
create trigger trg_commpay_immutable before update or delete on vendor_commission_payments for each row execute function block_ledger_mutation();

create table expenses (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id),
  category text not null,
  amount numeric(12,2) not null check (amount > 0),
  spent_on date not null default current_date,
  description text,
  recorded_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ───────────────────────── Notifications, AI, audit ─────────────────────────
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index idx_notif_user on notifications (user_id, created_at desc);

create table ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id),
  title text,
  messages jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table ai_action_logs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references ai_conversations(id),
  user_id uuid not null references profiles(id),
  tool text not null,
  input jsonb,
  output jsonb,
  approval text not null default 'not_required' check (approval in ('not_required','pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create table audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id text,
  action text not null,
  actor uuid,
  old_data jsonb,
  new_data jsonb,
  at timestamptz not null default now()
);
create or replace function audit_row() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log (table_name, row_id, action, actor, old_data, new_data)
  values (tg_table_name, coalesce((to_jsonb(new)->>'id'), (to_jsonb(old)->>'id')), tg_op, auth.uid(),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['customers','enquiries','tasks','bookings','payments','receipts','vendors','vendor_referrals','vendor_assignments','vendor_commissions','vendor_commission_payments','expenses','profiles']
  loop execute format('create trigger trg_audit_%1$s after insert or update or delete on %1$s for each row execute function audit_row()', t); end loop;
end $$;

-- ───────────────────────── Row Level Security ─────────────────────────
do $$ declare t text; begin
  foreach t in array array['profiles','app_settings','halls','packages','customers','enquiries','enquiry_notes','tasks','task_checklists','bookings','booking_holds','payments','receipts','vendors','vendor_services','vendor_referrals','vendor_assignments','vendor_commissions','vendor_commission_payments','expenses','notifications','ai_conversations','ai_action_logs','audit_log']
  loop execute format('alter table %I enable row level security', t); end loop;
end $$;

-- Staff full access to operational tables (admin/employee).
do $$ declare t text; begin
  foreach t in array array['halls','packages','customers','enquiries','enquiry_notes','tasks','task_checklists','bookings','booking_holds','vendor_services','vendor_referrals','vendor_commissions']
  loop
    execute format('create policy staff_all on %I for all to authenticated using (is_staff()) with check (is_staff())', t);
  end loop;
end $$;

-- Financial ledgers: staff read + insert only (payments inserted via record_payment()).
create policy staff_read on payments for select to authenticated using (is_staff());
create policy staff_read on receipts for select to authenticated using (is_staff());
create policy staff_read on vendor_commission_payments for select to authenticated using (is_staff());
create policy staff_ins on vendor_commission_payments for insert to authenticated with check (is_staff() and recorded_by = auth.uid());
create policy staff_read on expenses for select to authenticated using (is_staff());
create policy admin_write on expenses for all to authenticated using (is_admin()) with check (is_admin());

-- Profiles / settings / audit
create policy self_read on profiles for select to authenticated using (id = auth.uid() or is_staff());
create policy admin_manage on profiles for all to authenticated using (is_admin()) with check (is_admin());
create policy staff_read on app_settings for select to authenticated using (is_staff());
create policy admin_write on app_settings for update to authenticated using (is_admin()) with check (is_admin());
create policy admin_read on audit_log for select to authenticated using (is_admin());

-- Vendors: staff manage; a vendor sees only own record.
create policy staff_all on vendors for all to authenticated using (is_staff()) with check (is_staff());
create policy vendor_self on vendors for select to authenticated using (user_id = auth.uid());
create policy staff_all on vendor_assignments for all to authenticated using (is_staff()) with check (is_staff());
create policy vendor_own_read on vendor_assignments for select to authenticated
  using (vendor_id in (select id from vendors where user_id = auth.uid()));
create policy vendor_own_progress on vendor_assignments for update to authenticated
  using (vendor_id in (select id from vendors where user_id = auth.uid()))
  with check (vendor_id in (select id from vendors where user_id = auth.uid()));

-- Notifications & AI: owner only
create policy own on notifications for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on ai_conversations for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_read on ai_action_logs for select to authenticated using (user_id = auth.uid() or is_admin());

-- Vendors need to see their assigned bookings (limited by assignment); expose via security_invoker view.
create policy vendor_assigned_bookings on bookings for select to authenticated
  using (id in (select booking_id from vendor_assignments va join vendors v on v.id = va.vendor_id where v.user_id = auth.uid()));

-- Public website may read only published halls/packages.
create policy public_read on halls for select to anon using (is_active and deleted_at is null);
create policy public_read on packages for select to anon using (is_active and deleted_at is null);

-- Public website writes enquiries ONLY through the server (service role) after validation + rate limiting.
-- No anon policies exist on any table.

grant execute on function record_payment(uuid, payment_kind, numeric, payment_mode, date, text, text) to authenticated;
