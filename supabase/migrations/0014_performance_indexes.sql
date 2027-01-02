-- 0014_performance_indexes.sql
-- Query performance indexes for bookings, enquiries, payments, expenses, salaries, and vendor assignments.

create index if not exists idx_bookings_active_start
  on bookings (status, start_at)
  where deleted_at is null;

create index if not exists idx_bookings_customer_active
  on bookings (customer_id)
  where deleted_at is null;

create index if not exists idx_enquiries_active_created
  on enquiries (created_at desc)
  where deleted_at is null;

create index if not exists idx_enquiries_status_active
  on enquiries (status)
  where deleted_at is null;

create index if not exists idx_payments_booking_txn
  on payments (booking_id, txn_no);

create index if not exists idx_fn_expenses_booking_active
  on function_expenses (booking_id)
  where deleted_at is null;

create index if not exists idx_monthly_expenses_period_active
  on monthly_expenses (year, month)
  where deleted_at is null;

create index if not exists idx_salary_records_period
  on employee_salary_records (year, month);

create index if not exists idx_vendor_assignments_booking_vendor
  on vendor_assignments (booking_id, vendor_id);
