-- Table privileges for the Supabase API roles. RLS policies still decide which rows are visible.
grant usage on schema public to anon, authenticated, service_role;

-- Staff/vendor sessions (RLS-restricted)
grant select, insert, update, delete on all tables in schema public to authenticated;
-- Ledgers are append-only (also enforced by triggers + RLS)
revoke update, delete on payments, vendor_commission_payments, receipts, audit_log from authenticated;
revoke insert on payments, receipts, audit_log from authenticated;   -- payments go through record_payment()
grant usage, select on all sequences in schema public to authenticated;

-- Anonymous website visitors: published halls/packages only (RLS policy public_read)
grant select on halls, packages to anon;

-- Server-side secret key
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
