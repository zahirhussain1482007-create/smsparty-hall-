-- 0004: Master Booking Workflow – Sessions, Floors, Rooms, Discounts, Booking Receipts, Vendor Financials
-- Safe, additive migration: preserves all existing bookings, customers, payments, and receipts.

-- 1. Centralized Floor Pricing
create table if not exists floors (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  base_rate numeric(12,2) not null check (base_rate >= 0),
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into floors (code, name, base_rate, sort_order) values
  ('ground', 'Ground Floor', 16500, 1),
  ('first',  'First Floor',  22000, 2),
  ('second', 'Second Floor', 22000, 3),
  ('third',  'Third Floor',  10000, 4)
on conflict (code) do nothing;

-- 2. Centralized Room & Receipt Pricing Settings
alter table app_settings
  add column if not exists ac_room_price numeric(12,2) not null default 1500,
  add column if not exists non_ac_room_price numeric(12,2) not null default 1000,
  add column if not exists two_room_event_types text[] not null default array['Wedding','Engagement','Marriage','Anniversary'],
  add column if not exists booking_receipt_prefix text not null default 'SMS-BK';

-- 3. Extend Bookings (preserving all existing rows & columns)
alter table bookings
  add column if not exists session_type text check (session_type in ('morning','evening','both')),
  add column if not exists uses_floor_allocation boolean not null default false,
  add column if not exists hall_charges numeric(12,2) not null default 0,
  add column if not exists room_charges numeric(12,2) not null default 0,
  add column if not exists other_charges numeric(12,2) not null default 0,
  add column if not exists subtotal_amount numeric(12,2) not null default 0,
  add column if not exists discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  add column if not exists complimentary_rooms int not null default 0,
  add column if not exists ac_rooms int not null default 0,
  add column if not exists non_ac_rooms int not null default 0;

-- Allow multiple floors in the same session when uses_floor_allocation = true
alter table bookings drop constraint if exists no_confirmed_overlap;
alter table bookings add constraint no_confirmed_overlap exclude using gist (
  hall_id with =, tstzrange(block_start, block_end) with &&
) where (status = 'confirmed' and deleted_at is null and not uses_floor_allocation);

-- 4. Floor Allocations per Booking & Session
create table if not exists booking_floors (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  floor_id uuid not null references floors(id),
  event_date date not null,
  session text not null check (session in ('morning','evening')),
  rate numeric(12,2) not null check (rate >= 0),
  is_confirmed boolean not null default true,
  created_at timestamptz not null default now(),
  unique (booking_id, floor_id, session)
);

-- DB-level guarantee: same floor cannot be double-booked in the same date + session
create unique index if not exists uq_booking_floor_slot
  on booking_floors (floor_id, event_date, session)
  where (is_confirmed = true);

-- Keep booking_floors.is_confirmed synced when a booking is cancelled or soft-deleted
create or replace function sync_booking_floors_status() returns trigger language plpgsql as $$
begin
  update booking_floors
     set is_confirmed = (new.status = 'confirmed' and new.deleted_at is null)
   where booking_id = new.id;
  return new;
end $$;

drop trigger if exists trg_sync_booking_floors on bookings;
create trigger trg_sync_booking_floors
  after update of status, deleted_at on bookings
  for each row execute function sync_booking_floors_status();

-- 5. Automatic Customer Booking Confirmation Receipts (independent of advance payment)
create sequence if not exists booking_receipt_seq;
create table if not exists booking_receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique,
  booking_id uuid not null unique references bookings(id) on delete cascade,
  hall_charges numeric(12,2) not null default 0,
  room_charges numeric(12,2) not null default 0,
  other_charges numeric(12,2) not null default 0,
  subtotal_amount numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  final_amount numeric(12,2) not null default 0,
  issued_by uuid references profiles(id),
  issued_at timestamptz not null default now()
);

create or replace function issue_booking_receipt(p_booking uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_b bookings%rowtype;
  v_prefix text;
  v_rec_id uuid;
  v_no text;
begin
  if not is_staff() then raise exception 'Not authorised'; end if;
  select id into v_rec_id from booking_receipts where booking_id = p_booking;
  if found then
    -- Update snapshot if booking was edited
    select * into v_b from bookings where id = p_booking;
    update booking_receipts set
      hall_charges = v_b.hall_charges,
      room_charges = v_b.room_charges,
      other_charges = v_b.other_charges,
      subtotal_amount = v_b.subtotal_amount,
      discount_amount = v_b.discount_amount,
      final_amount = v_b.total_amount
    where id = v_rec_id;
    return v_rec_id;
  end if;

  select * into v_b from bookings where id = p_booking;
  if not found then raise exception 'Booking not found'; end if;

  select booking_receipt_prefix into v_prefix from app_settings where id = true;
  v_no := coalesce(v_prefix, 'SMS-BK') || '-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('booking_receipt_seq')::text, 5, '0');

  insert into booking_receipts (
    receipt_no, booking_id, hall_charges, room_charges, other_charges,
    subtotal_amount, discount_amount, final_amount, issued_by
  ) values (
    v_no, p_booking, v_b.hall_charges, v_b.room_charges, v_b.other_charges,
    v_b.subtotal_amount, v_b.discount_amount, v_b.total_amount, auth.uid()
  ) returning id into v_rec_id;

  return v_rec_id;
end $$;

-- 6. Vendor Financial Management (separate from customer revenue)
create table if not exists vendor_agreements (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors(id),
  booking_id uuid not null references bookings(id) on delete cascade,
  customer_id uuid not null references customers(id),
  service_category vendor_category not null,
  agreed_vendor_amount numeric(12,2) not null default 0 check (agreed_vendor_amount >= 0),
  commission_amount numeric(12,2) not null default 0 check (commission_amount >= 0),
  commission_pct numeric(5,2),
  net_vendor_payable numeric(12,2) generated always as (greatest(agreed_vendor_amount - commission_amount, 0)) stored,
  vendor_paid_amount numeric(12,2) not null default 0 check (vendor_paid_amount >= 0),
  commission_received_amount numeric(12,2) not null default 0 check (commission_received_amount >= 0),
  commission_status text not null default 'pending' check (commission_status in ('pending','partially_received','received','disputed','cancelled')),
  payment_status text not null default 'pending' check (payment_status in ('pending','partially_paid','paid','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vendor_id, booking_id)
);

-- 7. RLS & Grants
alter table floors enable row level security;
alter table booking_floors enable row level security;
alter table booking_receipts enable row level security;
alter table vendor_agreements enable row level security;

drop policy if exists staff_read_floors on floors;
create policy staff_read_floors on floors for select to authenticated using (is_staff());
drop policy if exists admin_manage_floors on floors;
create policy admin_manage_floors on floors for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists staff_read_bf on booking_floors;
create policy staff_read_bf on booking_floors for select to authenticated using (is_staff());
drop policy if exists staff_insert_bf on booking_floors;
create policy staff_insert_bf on booking_floors for insert to authenticated with check (is_staff());
drop policy if exists admin_manage_bf on booking_floors;
create policy admin_manage_bf on booking_floors for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists staff_all_br on booking_receipts;
create policy staff_all_br on booking_receipts for select to authenticated using (is_staff());
drop policy if exists staff_ins_br on booking_receipts;
create policy staff_ins_br on booking_receipts for insert to authenticated with check (is_staff());
drop policy if exists admin_all_br on booking_receipts;
create policy admin_all_br on booking_receipts for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists admin_all_va on vendor_agreements;
create policy admin_all_va on vendor_agreements for all to authenticated using (is_admin()) with check (is_admin());

grant select, insert, update, delete on floors, booking_floors, booking_receipts, vendor_agreements to authenticated;
grant all on floors, booking_floors, booking_receipts, vendor_agreements to service_role;
grant usage, select on sequence booking_receipt_seq to authenticated, service_role;
grant execute on function issue_booking_receipt(uuid) to authenticated, service_role;
