-- 第 0 階段地基：其餘 6 張資料表、約束條件與資料列權限（RLS）。
-- 接在 20261117000000_a_profiles.sql 之後套用。
--
-- 權限原則：
-- - 前端只能「讀」；行程、成員、評分、回報、信用紀錄的新增與修改，一律由各組員的資料庫函式（RPC）處理。
-- - 唯一例外是聊天訊息：團內成員可以直接新增自己的訊息（C 也可以改用函式）。
-- - security definer 函式一律 set search_path = ''，資料表寫完整名稱。

-- ---------------------------------------------------------------------------
-- 權限判斷小工具（security definer：避免 trips 與 trip_members 的權限互相引用造成無限遞迴）
-- ---------------------------------------------------------------------------

-- 目前登入者是否為管理者
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = (select auth.uid())), false);
$$;

-- ---------------------------------------------------------------------------
-- trips（行程，D2）
-- ---------------------------------------------------------------------------
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id),
  pickup text not null,
  destination text not null,
  dest_lat double precision not null,
  dest_lng double precision not null,
  depart_at timestamptz not null,
  max_members smallint not null,
  gender_pref text not null default 'any',
  note text not null default '',
  status text not null default 'recruiting',
  created_at timestamptz not null default now(),
  constraint trips_pickup_value check (pickup in ('zq10', 'main_gate', 'shanju')),
  constraint trips_destination_length check (char_length(btrim(destination)) between 1 and 30),
  constraint trips_dest_coord_range check (dest_lat between -90 and 90 and dest_lng between -180 and 180),
  constraint trips_max_members_range check (max_members between 2 and 4),
  constraint trips_gender_pref_value check (gender_pref in ('any', 'same')),
  constraint trips_note_length check (char_length(note) <= 100),
  constraint trips_status_value check (status in ('recruiting', 'closed', 'departed', 'completed', 'cancelled')),
  -- 最多提前 7 天開團
  constraint trips_advance_limit check (depart_at <= created_at + interval '7 days')
);

comment on table public.trips is '行程：上車點、目的地（文字與座標）、出發時間、人數上限、性別偏好、備註、狀態';
comment on column public.trips.pickup is 'zq10＝自強十舍門口、main_gate＝正門、shanju＝山居';

create index trips_status_depart_idx on public.trips (status, depart_at);
create index trips_host_idx on public.trips (host_id);

-- ---------------------------------------------------------------------------
-- trip_members（成員，D3）。目前人數＝status = 'joined' 的筆數，不另存欄位
-- ---------------------------------------------------------------------------
create table public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  role text not null default 'member',
  status text not null default 'joined',
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  -- 同一人同一行程只能一筆
  primary key (trip_id, user_id),
  constraint trip_members_role_value check (role in ('host', 'member')),
  constraint trip_members_status_value check (status in ('joined', 'left', 'completed', 'no_show')),
  constraint trip_members_left_at check ((status = 'left') = (left_at is not null))
);

-- 每團只有一位主揪
create unique index trip_members_one_host_idx on public.trip_members (trip_id) where role = 'host';
create index trip_members_user_idx on public.trip_members (user_id);

-- 目前登入者是否在團內（未退出：joined、completed、no_show 都算）
create function public.is_trip_member(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members m
     where m.trip_id = p_trip_id
       and m.user_id = (select auth.uid())
       and m.status <> 'left'
  );
$$;

-- 可以看到這個行程嗎：招募中的團、自己開的或參加過的團（含已退出）、管理者
create function public.can_view_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trips t
     where t.id = p_trip_id
       and (
         t.status = 'recruiting'
         or t.host_id = (select auth.uid())
         or exists (select 1 from public.trip_members m where m.trip_id = t.id and m.user_id = (select auth.uid()))
         or public.is_admin()
       )
  );
$$;

-- ---------------------------------------------------------------------------
-- messages（聊天訊息，D3）。sender_id 為 null 代表系統訊息（只能由函式寫入）
-- ---------------------------------------------------------------------------
create table public.messages (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  sender_id uuid references public.profiles (id) default auth.uid(),
  content text not null,
  created_at timestamptz not null default now(),
  constraint messages_content_length check (char_length(btrim(content)) between 1 and 500)
);

create index messages_trip_created_idx on public.messages (trip_id, created_at);

-- ---------------------------------------------------------------------------
-- ratings（互評，D1）
-- ---------------------------------------------------------------------------
create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  rater_id uuid not null references public.profiles (id),
  ratee_id uuid not null references public.profiles (id),
  score smallint not null,
  reason text,
  created_at timestamptz not null default now(),
  -- 同一行程每人對每人限評一次
  constraint ratings_once unique (trip_id, rater_id, ratee_id),
  constraint ratings_not_self check (rater_id <> ratee_id),
  constraint ratings_score_range check (score between 1 and 5),
  -- 低於 2 分必須有原因
  constraint ratings_low_score_reason check (score >= 2 or (reason is not null and char_length(btrim(reason)) > 0))
);

create index ratings_ratee_idx on public.ratings (ratee_id);

-- ---------------------------------------------------------------------------
-- credit_events（信用紀錄，D1）：只記錄，不自動處罰
-- ---------------------------------------------------------------------------
create table public.credit_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  trip_id uuid not null references public.trips (id) on delete cascade,
  type text not null,
  created_at timestamptz not null default now(),
  constraint credit_events_type_value check (type in ('left_after_close', 'no_show'))
);

create index credit_events_user_idx on public.credit_events (user_id);

-- ---------------------------------------------------------------------------
-- reports（問題回報，D4）
-- ---------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id),
  reported_id uuid references public.profiles (id),
  category text not null,
  description text not null,
  status text not null default 'pending',
  decision text,
  resolved_by uuid references public.profiles (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint reports_category_length check (char_length(btrim(category)) between 1 and 20),
  constraint reports_description_length check (char_length(btrim(description)) between 1 and 500),
  constraint reports_status_value check (status in ('pending', 'resolved')),
  constraint reports_resolved_fields check (
    (status = 'pending' and decision is null and resolved_at is null)
    or (status = 'resolved' and decision is not null and resolved_at is not null)
  )
);

create index reports_status_idx on public.reports (status, created_at);

-- ---------------------------------------------------------------------------
-- 暱稱查詢：其他人只看得到暱稱，看不到信箱與性別
-- （不使用 security_invoker：要略過 profiles 只能讀自己那一列的限制，但只公開 id 與暱稱）
-- ---------------------------------------------------------------------------
create view public.profile_names as
  select p.id, p.nickname
    from public.profiles p
   where p.terms_accepted_at is not null;

comment on view public.profile_names is '公開的暱稱對照表：只有 id 與暱稱，給行程、聊天、回報顯示名字用';

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.messages enable row level security;
alter table public.ratings enable row level security;
alter table public.credit_events enable row level security;
alter table public.reports enable row level security;

-- profiles：沿用「讀取自己的 profile」，另外讓管理者讀全部
create policy "管理者讀取所有 profile" on public.profiles
  for select to authenticated
  using (public.is_admin());

create policy "讀取看得到的行程" on public.trips
  for select to authenticated
  using (public.can_view_trip(id));

create policy "讀取看得到的行程成員" on public.trip_members
  for select to authenticated
  using (public.can_view_trip(trip_id));

create policy "團內成員讀取訊息" on public.messages
  for select to authenticated
  using (public.is_trip_member(trip_id));

create policy "團內成員發送自己的訊息" on public.messages
  for insert to authenticated
  with check (sender_id = (select auth.uid()) and public.is_trip_member(trip_id));

create policy "讀取自己給的評分" on public.ratings
  for select to authenticated
  using (rater_id = (select auth.uid()) or public.is_admin());

create policy "讀取自己的信用紀錄" on public.credit_events
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy "回報者與管理者讀取回報" on public.reports
  for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_admin());

-- ---------------------------------------------------------------------------
-- 資料表權限：未登入者什麼都不能用；登入者只能讀（RLS 再過濾），訊息可新增
-- ---------------------------------------------------------------------------
revoke all on public.trips, public.trip_members, public.messages, public.ratings,
              public.credit_events, public.reports, public.profile_names
  from anon, authenticated;

grant select on public.trips, public.trip_members, public.messages, public.ratings,
                public.credit_events, public.reports, public.profile_names
  to authenticated;

grant insert (trip_id, content) on public.messages to authenticated;

revoke execute on function public.is_admin(), public.is_trip_member(uuid), public.can_view_trip(uuid)
  from public, anon;
grant execute on function public.is_admin(), public.is_trip_member(uuid), public.can_view_trip(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime：聊天室即時收訊息（仍受上面的 RLS 限制）
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.messages;
