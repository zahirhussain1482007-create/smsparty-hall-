-- Enable Supabase Realtime replication for live synchronization across Admin & Staff dashboards.
do $$
declare
  t text;
begin
  foreach t in array array['bookings','payments','enquiries','booking_holds','vendor_commissions'] loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception
      when duplicate_object then null;
    end;
  end loop;
end $$;
