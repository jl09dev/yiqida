-- A：路線點地基。D 的 RPC 應檢查主揪、departed、分享同意並鎖定行程。
begin;
create table public.trip_route_points (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  recorded_at timestamptz not null default now()
);
create index trip_route_points_trip_time_idx on public.trip_route_points(trip_id, recorded_at, id);
comment on table public.trip_route_points is '主揪分享的路線；只有團內成員與管理者可讀，D 的 RPC 寫入，完成 90 天後清除';
alter table public.trip_route_points enable row level security;
create policy "團內成員與管理者讀取路線" on public.trip_route_points
  for select to authenticated using (public.is_trip_member(trip_id) or public.is_admin());
revoke all on public.trip_route_points from public, anon, authenticated;
revoke all on sequence public.trip_route_points_id_seq from public, anon, authenticated;
grant select on public.trip_route_points to authenticated;
alter publication supabase_realtime add table public.trip_route_points;
commit;
