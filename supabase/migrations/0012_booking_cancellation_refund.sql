-- 0012: Booking Cancellation, Refund Tracking & Order Management Sync
-- Safe, additive migration preserving all existing bookings, orders, and payment records.

-- 1. Extend bookings with cancellation & refund metadata
alter table bookings
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references profiles(id),
  add column if not exists cancellation_reason text,
  add column if not exists refund_applicable boolean not null default false,
  add column if not exists refund_amount numeric(12,2) not null default 0,
  add column if not exists non_refundable_amount numeric(12,2) not null default 0,
  add column if not exists refund_status text default 'no_refund';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_refund_status_check') then
    alter table bookings add constraint bookings_refund_status_check
      check (refund_status is null or refund_status in ('no_refund', 'refund_completed'));
  end if;
end $$;

-- 2. Extend enquiries (Order Management) with cancellation & refund sync fields
alter table enquiries
  add column if not exists cancelled_booking_id uuid references bookings(id),
  add column if not exists original_booking_amount numeric(12,2),
  add column if not exists refund_amount numeric(12,2) not null default 0,
  add column if not exists non_refundable_amount numeric(12,2) not null default 0,
  add column if not exists cancellation_date timestamptz,
  add column if not exists cancellation_reason text,
  add column if not exists refund_status text default 'no_refund';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'enquiries_refund_status_check') then
    alter table enquiries add constraint enquiries_refund_status_check
      check (refund_status is null or refund_status in ('no_refund', 'refund_completed'));
  end if;
end $$;

-- 3. Cancellation Audit History Table
create table if not exists booking_cancellation_logs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id),
  enquiry_id uuid references enquiries(id),
  action text not null,
  original_amount numeric(12,2) not null default 0,
  refund_amount numeric(12,2) not null default 0,
  non_refundable_amount numeric(12,2) not null default 0,
  refund_status text not null,
  reason text,
  actor_id uuid references profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_cancel_logs_booking on booking_cancellation_logs (booking_id, created_at desc);
create index if not exists idx_cancel_logs_enquiry on booking_cancellation_logs (enquiry_id, created_at desc);

alter table booking_cancellation_logs enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where tablename = 'booking_cancellation_logs' and policyname = 'admin_only_cancellation_logs'
  ) then
    create policy admin_only_cancellation_logs on booking_cancellation_logs
      for all using (is_admin()) with check (is_admin());
  end if;
end $$;

grant select, insert on booking_cancellation_logs to authenticated;

-- 4. Atomic Transaction Function: Cancel Booking + Sync Order Management + Audit Log
create or replace function cancel_booking_with_refund(
  p_booking_id uuid,
  p_refund_applicable boolean,
  p_refund_amount numeric,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking bookings%rowtype;
  v_paid numeric(12,2) := 0;
  v_refund numeric(12,2) := 0;
  v_non_refundable numeric(12,2) := 0;
  v_refund_status text := 'no_refund';
  v_enquiry_id uuid;
begin
  if not is_admin() then
    raise exception 'Admin access required';
  end if;

  select * into v_booking from bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found';
  end if;

  if v_booking.status = 'cancelled' then
    raise exception 'This booking is already cancelled';
  end if;

  select coalesce(net_received, 0) into v_paid
  from booking_balances
  where booking_id = p_booking_id;

  if p_refund_applicable then
    v_refund := greatest(coalesce(p_refund_amount, 0), 0);
    if v_refund > v_paid then
      raise exception 'Refund amount (%) cannot exceed amount paid (%)', v_refund, v_paid;
    end if;
    v_refund_status := 'no_refund';
  else
    v_refund := 0;
    v_refund_status := 'no_refund';
  end if;

  v_non_refundable := greatest(v_paid - v_refund, 0);

  -- Update booking status to cancelled (never delete)
  update bookings set
    status = 'cancelled',
    cancelled_at = now(),
    cancelled_by = auth.uid(),
    cancellation_reason = nullif(trim(coalesce(p_reason, '')), ''),
    refund_applicable = p_refund_applicable,
    refund_amount = v_refund,
    non_refundable_amount = v_non_refundable,
    refund_status = v_refund_status
  where id = p_booking_id;

  -- Release floor slots so calendar availability updates immediately
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'booking_floors') then
    update booking_floors set is_confirmed = false where booking_id = p_booking_id;
  end if;

  -- Sync with existing Order (enquiries) or create one if booking had none
  v_enquiry_id := v_booking.enquiry_id;
  if v_enquiry_id is not null then
    update enquiries set
      status = 'cancelled',
      cancelled_booking_id = p_booking_id,
      original_booking_amount = v_booking.total_amount,
      refund_amount = v_refund,
      non_refundable_amount = v_non_refundable,
      cancellation_date = now(),
      cancellation_reason = nullif(trim(coalesce(p_reason, '')), ''),
      refund_status = v_refund_status
    where id = v_enquiry_id;
  else
    insert into enquiries (
      customer_id, event_type, event_date, hall_id, guest_count,
      source, status, created_by,
      cancelled_booking_id, original_booking_amount, refund_amount,
      non_refundable_amount, cancellation_date, cancellation_reason, refund_status
    ) values (
      v_booking.customer_id, v_booking.event_category, v_booking.start_at::date,
      v_booking.hall_id, v_booking.guest_count,
      'walk_in', 'cancelled', auth.uid(),
      p_booking_id, v_booking.total_amount, v_refund,
      v_non_refundable, now(), nullif(trim(coalesce(p_reason, '')), ''), v_refund_status
    )
    returning id into v_enquiry_id;

    update bookings set enquiry_id = v_enquiry_id where id = p_booking_id;
  end if;

  -- Audit log
  insert into booking_cancellation_logs (
    booking_id, enquiry_id, action, original_amount,
    refund_amount, non_refundable_amount, refund_status, reason, actor_id
  ) values (
    p_booking_id, v_enquiry_id, 'cancelled', v_booking.total_amount,
    v_refund, v_non_refundable, v_refund_status,
    nullif(trim(coalesce(p_reason, '')), ''), auth.uid()
  );

  return jsonb_build_object(
    'ok', true,
    'booking_id', p_booking_id,
    'enquiry_id', v_enquiry_id,
    'refund_amount', v_refund,
    'non_refundable_amount', v_non_refundable,
    'refund_status', v_refund_status
  );
end;
$$;

notify pgrst, 'reload schema';
