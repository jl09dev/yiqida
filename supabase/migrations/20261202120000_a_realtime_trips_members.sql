-- A：只加入 publication，不變更 RLS、GRANT 或 replica identity。
-- 只訂閱 INSERT / UPDATE；DELETE 無法套用相同的逐列 RLS 過濾，不用於通知。
do $$
begin
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trips') then
    alter publication supabase_realtime add table public.trips;
  end if;
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trip_members') then
    alter publication supabase_realtime add table public.trip_members;
  end if;
end;
$$;
