-- 0010: Performance Indexes & Query Optimisation
-- Safe, additive migration preserving all existing data and RLS policies.

-- Bookings hot-path indexes
create index if not exists idx_bookings_status_start on bookings (status, start_at) where deleted_at is null;
create index if not exists idx_bookings_customer on bookings (customer_id) where deleted_at is null;
create index if not exists idx_bookings_no_desc on bookings (booking_no desc);

-- Payments & Balances
create index if not exists idx_payments_booking_date on payments (booking_id, txn_date desc);
create index if not exists idx_payments_txn_no on payments (txn_no desc);

-- Vendor associations & commissions
create index if not exists idx_vendor_assignments_vendor on vendor_assignments (vendor_id, booking_id);
create index if not exists idx_vendor_referrals_vendor on vendor_referrals (vendor_id, booking_id);
create index if not exists idx_vendor_commissions_referral on vendor_commissions (referral_id);

-- Expenses & Salaries
create index if not exists idx_fn_exp_date_status on function_expenses (payment_date, payment_status) where deleted_at is null;
create index if not exists idx_mo_exp_ym_status on monthly_expenses (year, month, payment_status) where deleted_at is null;
create index if not exists idx_emp_sal_ym_status on employee_salary_records (year, month, payment_status);
create index if not exists idx_expense_audit_entity_date on expense_audit_logs (entity_table, created_at desc);

-- Enquiries & Tasks
create index if not exists idx_enquiries_created on enquiries (created_at desc) where deleted_at is null;
create index if not exists idx_tasks_due_status on tasks (due_at, status);

notify pgrst, 'reload schema';
