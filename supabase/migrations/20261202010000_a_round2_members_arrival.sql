-- A：第二輪成員狀態、到場欄位與上車點。B/C 的 RPC 留待各自第二輪更新。
begin;
alter table public.trip_members drop constraint trip_members_status_value;
alter table public.trip_members add constraint trip_members_status_value
  check (status in ('pending', 'rejected', 'joined', 'left', 'completed', 'no_show'));
alter table public.trip_members drop constraint trip_members_left_at;
alter table public.trip_members add constraint trip_members_left_at check (
  (status = 'left' and left_at is not null)
  or (status in ('pending', 'rejected', 'joined', 'completed', 'no_show') and left_at is null)
);
alter table public.trip_members
  add column arrived_at timestamptz,
  add column arrived_by text,
  add constraint trip_members_arrival_pair check (
    (arrived_at is null and arrived_by is null)
    or (arrived_at is not null and arrived_by is not null and arrived_by in ('gps', 'host'))
  );
comment on column public.trip_members.arrived_at is '到場時間；僅由 C 的 RPC 寫入，不保存原始定位';
comment on column public.trip_members.arrived_by is 'gps＝80 公尺內定位確認；host＝主揪手動確認';
-- 現有 authenticated 只有 SELECT；不授予 UPDATE，未來 C 使用 security definer RPC。

create or replace function public.is_trip_member(p_trip_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trip_members m
    where m.trip_id = p_trip_id and m.user_id = (select auth.uid())
      and m.status in ('joined', 'completed', 'no_show')
  );
$$;
revoke execute on function public.is_trip_member(uuid) from public, anon;
grant execute on function public.is_trip_member(uuid) to authenticated;
-- can_view_trip 不依狀態排除自己的紀錄，pending/rejected 仍可看明細及申請狀態。

create table public.pickup_locations (
  id text primary key check (id in ('zq10', 'main_gate', 'shanju')),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180)
);
comment on table public.pickup_locations is '上車點初始座標；實地確認後以新 migration 更新，前端與到場 RPC 皆讀此表';
insert into public.pickup_locations (id, latitude, longitude) values
  ('zq10', 24.979774, 121.572000),
  ('main_gate', 24.987417, 121.575920),
  ('shanju', 24.979538, 121.570857);
alter table public.pickup_locations enable row level security;
create policy "登入者讀取上車點" on public.pickup_locations
  for select to authenticated using (true);
revoke all on public.pickup_locations from public, anon, authenticated;
grant select on public.pickup_locations to authenticated;
commit;
