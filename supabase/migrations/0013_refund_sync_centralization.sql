  -- 0013_refund_sync_centralization.sql
  -- Centralised financial source of truth, payment-to-refund linking, and atomic refund processing.

  -- 0. Ensure refund_status & refund_completed_at exist and support only ('no_refund', 'refund_completed')
  alter table bookings add column if not exists refund_completed_at timestamptz;
  alter table bookings alter column refund_status drop not null;
  update bookings set refund_status = 'no_refund' where refund_status is null or refund_status = 'refund_pending';
  alter table bookings drop constraint if exists bookings_refund_status_check;
  alter table bookings add constraint bookings_refund_status_check
    check (refund_status is null or refund_status in ('no_refund', 'refund_completed'));

  alter table enquiries alter column refund_status drop not null;
  update enquiries set refund_status = 'no_refund' where refund_status is null or refund_status = 'refund_pending';
  alter table enquiries drop constraint if exists enquiries_refund_status_check;
  alter table enquiries add constraint enquiries_refund_status_check
    check (refund_status is null or refund_status in ('no_refund', 'refund_completed'));

  -- 1. Link refund transactions to original payment records + add performance indexes
  alter table payments
    add column if not exists parent_payment_id uuid references payments(id);

  create index if not exists idx_payments_customer on payments (customer_id);
  create index if not exists idx_payments_txn_date on payments (txn_date);
  create index if not exists idx_payments_kind on payments (kind);
  create index if not exists idx_payments_parent on payments (parent_payment_id);
  create index if not exists idx_bookings_enquiry on bookings (enquiry_id);

  -- 2. Centralised single-source-of-truth view for booking financial summaries
  create or replace view booking_financial_summary as
  select
    b.id as booking_id,
    b.booking_no,
    b.customer_id,
    b.enquiry_id,
    b.status as booking_status,
    b.total_amount::numeric(12,2) as agreed_amount,
    coalesce(sum(case when p.kind in ('advance','subsequent','final','adjustment') then p.amount else 0 end), 0)::numeric(12,2) as gross_collected,
    coalesce(sum(case when p.kind = 'refund' then p.amount else 0 end), 0)::numeric(12,2) as total_refunded,
    (
      coalesce(sum(case when p.kind in ('advance','subsequent','final','adjustment') then p.amount else 0 end), 0) -
      coalesce(sum(case when p.kind = 'refund' then p.amount else 0 end), 0)
    )::numeric(12,2) as net_paid,
    case
      when b.status = 'cancelled' then 0::numeric(12,2)
      else (
        b.total_amount - (
          coalesce(sum(case when p.kind in ('advance','subsequent','final','adjustment') then p.amount else 0 end), 0) -
          coalesce(sum(case when p.kind = 'refund' then p.amount else 0 end), 0)
        )
      )::numeric(12,2)
    end as balance,
    coalesce(sum(case when p.kind = 'advance' then p.amount else 0 end), 0)::numeric(12,2) as advance_paid,
    min(p.txn_no) as first_txn_no,
    max(case when p.kind = 'refund' then p.txn_no end) as refund_txn_no
  from bookings b
  left join payments p on p.booking_id = b.id
  where b.deleted_at is null
  group by b.id;

  alter view booking_financial_summary set (security_invoker = true);

  -- 3. Atomic RPC to process a booking refund and sync payments, bookings, enquiries, and audit logs
  create or replace function process_booking_refund(
    p_booking_id uuid,
    p_refund_amount numeric default null,
    p_mode payment_mode default 'bank_transfer',
    p_reference text default null,
    p_notes text default null
  )
  returns jsonb
  language plpgsql
  security definer
  set search_path = public
  as $$
  declare
    v_b bookings%rowtype;
    v_gross numeric(12,2);
    v_already_refunded numeric(12,2);
    v_net_available numeric(12,2);
    v_refund_amt numeric(12,2);
    v_non_refundable numeric(12,2);
    v_parent_payment_id uuid;
    v_refund_payment_id uuid;
  begin
    if not is_admin() then
      raise exception 'Only Admin can process booking refunds';
    end if;

    select * into v_b
    from bookings
    where id = p_booking_id and deleted_at is null
    for update;

    if not found then
      raise exception 'Booking not found';
    end if;

    if v_b.status <> 'cancelled' then
      raise exception 'Only cancelled bookings can have a refund processed';
    end if;

    if v_b.refund_status = 'refund_completed' then
      raise exception 'Refund has already been completed for this booking';
    end if;

    select
      coalesce(sum(case when kind in ('advance','subsequent','final','adjustment') then amount else 0 end), 0),
      coalesce(sum(case when kind = 'refund' then amount else 0 end), 0),
      (array_agg(id order by txn_no asc) filter (where kind in ('advance','subsequent','final','adjustment')))[1]
    into v_gross, v_already_refunded, v_parent_payment_id
    from payments
    where booking_id = p_booking_id;

    v_net_available := greatest(v_gross - v_already_refunded, 0);
    v_refund_amt := coalesce(p_refund_amount, v_b.refund_amount, 0);

    if v_refund_amt <= 0 then
      raise exception 'Refund amount must be greater than zero';
    end if;

    if v_refund_amt > v_net_available then
      raise exception 'Refund amount (%) exceeds available net collected (%)', v_refund_amt, v_net_available;
    end if;

    -- Prevent accidental duplicate refund if a refund transaction already exists
    if v_already_refunded > 0 then
      raise exception 'A refund transaction has already been recorded for this booking';
    end if;

    insert into payments (
      booking_id, customer_id, kind, amount, mode, txn_date, reference, recorded_by, notes, parent_payment_id
    )
    values (
      p_booking_id,
      v_b.customer_id,
      'refund',
      v_refund_amt,
      coalesce(p_mode, 'bank_transfer'),
      current_date,
      coalesce(nullif(trim(p_reference), ''), 'REFUND-COMPLETED'),
      auth.uid(),
      coalesce(nullif(trim(p_notes), ''), 'Cancellation refund processed for Booking #' || v_b.booking_no),
      v_parent_payment_id
    )
    returning id into v_refund_payment_id;

    v_non_refundable := greatest(v_gross - v_refund_amt, 0);

    update bookings set
      refund_applicable = true,
      refund_amount = v_refund_amt,
      non_refundable_amount = v_non_refundable,
      refund_status = 'refund_completed',
      refund_completed_at = now()
    where id = p_booking_id;

    if v_b.enquiry_id is not null then
      update enquiries set
        refund_amount = v_refund_amt,
        non_refundable_amount = v_non_refundable,
        refund_status = 'refund_completed',
        updated_at = now()
      where id = v_b.enquiry_id;

      insert into enquiry_notes (enquiry_id, author_id, body, kind)
      values (
        v_b.enquiry_id,
        auth.uid(),
        'Refund of ₹' || to_char(v_refund_amt, 'FM999,999,990.00') || ' processed and marked Refund Completed for Booking #' || v_b.booking_no || '.',
        'note'
      );
    end if;

    insert into booking_cancellation_logs (
      booking_id, enquiry_id, action, original_amount, refund_amount,
      non_refundable_amount, refund_status, reason, actor_id
    )
    values (
      p_booking_id, v_b.enquiry_id, 'refund_completed', v_b.total_amount, v_refund_amt,
      v_non_refundable, 'refund_completed', 'Refund processed and linked to original payment', auth.uid()
    );

    return jsonb_build_object(
      'booking_id', p_booking_id,
      'refund_payment_id', v_refund_payment_id,
      'parent_payment_id', v_parent_payment_id,
      'refund_amount', v_refund_amt,
      'net_retained', v_non_refundable,
      'refund_status', 'refund_completed'
    );
  end;
  $$;

  grant execute on function process_booking_refund(uuid, numeric, payment_mode, text, text) to authenticated;

  -- 4. One-time idempotent backfill for cancelled bookings that have refund_amount > 0 without a refund payment row
  do $$
  declare
    r record;
    v_parent uuid;
    v_gross numeric(12,2);
    v_non_ref numeric(12,2);
  begin
    for r in
      select b.id, b.booking_no, b.customer_id, b.enquiry_id, b.refund_amount, b.cancelled_by
      from bookings b
      where b.status = 'cancelled'
        and b.deleted_at is null
        and coalesce(b.refund_amount, 0) > 0
        and not exists (
          select 1 from payments p where p.booking_id = b.id and p.kind = 'refund'
        )
    loop
      select
        coalesce(sum(case when kind in ('advance','subsequent','final','adjustment') then amount else 0 end), 0),
        (array_agg(id order by txn_no asc) filter (where kind in ('advance','subsequent','final','adjustment')))[1]
      into v_gross, v_parent
      from payments
      where booking_id = r.id;

      if v_gross >= r.refund_amount then
        insert into payments (
          booking_id, customer_id, kind, amount, mode, txn_date, reference, recorded_by, notes, parent_payment_id
        )
        values (
          r.id,
          r.customer_id,
          'refund',
          r.refund_amount,
          'bank_transfer',
          current_date,
          'REFUND-COMPLETED',
          coalesce(r.cancelled_by, (select id from profiles where role = 'admin' limit 1)),
          'Cancellation refund processed for Booking #' || r.booking_no,
          v_parent
        );

        v_non_ref := greatest(v_gross - r.refund_amount, 0);

        update bookings set
          refund_status = 'refund_completed',
          non_refundable_amount = v_non_ref,
          refund_completed_at = coalesce(refund_completed_at, now())
        where id = r.id;

        if r.enquiry_id is not null then
          update enquiries set
            refund_status = 'refund_completed',
            non_refundable_amount = v_non_ref,
            updated_at = now()
          where id = r.enquiry_id;
        end if;
      end if;
    end loop;
  end $$;
