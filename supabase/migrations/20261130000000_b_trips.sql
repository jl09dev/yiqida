-- B：開團與加團。寫入只透過 RPC，並由資料庫再次驗證所有條件。

create or replace function public.create_trip(
  p_pickup text,
  p_destination text,
  p_dest_lat double precision,
  p_dest_lng double precision,
  p_depart_at timestamptz,
  p_max_members integer,
  p_gender_pref text,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_trip_id uuid;
  v_now timestamptz := now();
  v_destination text := btrim(coalesce(p_destination, ''));
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入再開團');
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and p.terms_accepted_at is not null
      and p.nickname is not null and p.gender is not null
  ) then
    return jsonb_build_object('ok', false, 'reason', '請先完成初次設定');
  end if;

  if p_pickup is null or p_pickup not in ('zq10', 'main_gate', 'shanju') then
    return jsonb_build_object('ok', false, 'reason', '請選擇有效的上車點');
  end if;
  if char_length(v_destination) not between 1 and 30 then
    return jsonb_build_object('ok', false, 'reason', '目的地需填寫 1 到 30 個字');
  end if;
  if p_dest_lat is null or p_dest_lng is null
     or p_dest_lat not between -90 and 90 or p_dest_lng not between -180 and 180 then
    return jsonb_build_object('ok', false, 'reason', '請在地圖上設定有效的下車位置');
  end if;
  if p_depart_at is null or p_depart_at <= v_now then
    return jsonb_build_object('ok', false, 'reason', '出發時間必須晚於現在');
  end if;
  if p_depart_at > v_now + interval '7 days' then
    return jsonb_build_object('ok', false, 'reason', '最多只能提前 7 天開團');
  end if;
  if p_max_members is null or p_max_members not between 2 and 4 then
    return jsonb_build_object('ok', false, 'reason', '人數上限需為 2 到 4 人');
  end if;
  if p_gender_pref is null or p_gender_pref not in ('any', 'same') then
    return jsonb_build_object('ok', false, 'reason', '請選擇有效的同行條件');
  end if;
  if char_length(v_note) > 100 then
    return jsonb_build_object('ok', false, 'reason', '備註最多 100 個字');
  end if;

  insert into public.trips (host_id, pickup, destination, dest_lat, dest_lng, depart_at, max_members, gender_pref, note)
  values (v_user_id, p_pickup, v_destination, p_dest_lat, p_dest_lng, p_depart_at, p_max_members, p_gender_pref, v_note)
  returning id into v_trip_id;

  insert into public.trip_members (trip_id, user_id, role, status)
  values (v_trip_id, v_user_id, 'host', 'joined');

  insert into public.messages (trip_id, sender_id, content)
  values (v_trip_id, null, '行程已建立');

  return jsonb_build_object('ok', true, 'id', v_trip_id);
end;
$$;

create or replace function public.join_trip(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_trip public.trips;
  v_existing public.trip_members;
  v_member_count integer;
  v_user_gender text;
  v_host_gender text;
  v_nickname text;
  v_has_existing boolean := false;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入再加入');
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and p.terms_accepted_at is not null
      and p.nickname is not null and p.gender is not null
  ) then
    return jsonb_build_object('ok', false, 'reason', '請先完成初次設定');
  end if;

  select t.* into v_trip
  from public.trips t
  where t.id = p_trip_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', '找不到這個行程');
  end if;

  select m.* into v_existing
  from public.trip_members m
  where m.trip_id = p_trip_id and m.user_id = v_user_id;
  v_has_existing := found;

  -- 重複送出已成功的加入請求不會新增第二筆成員。
  if v_has_existing and v_existing.status = 'joined' then
    return jsonb_build_object('ok', true);
  end if;

  if v_trip.status <> 'recruiting' then
    return jsonb_build_object('ok', false, 'reason', '這個團已停止招募');
  end if;
  if v_trip.depart_at <= now() then
    return jsonb_build_object('ok', false, 'reason', '出發時間已過');
  end if;

  select count(*) into v_member_count
  from public.trip_members m
  where m.trip_id = p_trip_id and m.status = 'joined';
  if v_member_count >= v_trip.max_members then
    return jsonb_build_object('ok', false, 'reason', '名額已滿');
  end if;

  if v_trip.gender_pref = 'same' then
    select me.gender, host.gender into v_user_gender, v_host_gender
    from public.profiles me
    join public.profiles host on host.id = v_trip.host_id
    where me.id = v_user_id;
    if v_user_gender is null or v_host_gender is null or v_user_gender <> v_host_gender then
      return jsonb_build_object('ok', false, 'reason', '此團限同性別');
    end if;
  end if;

  if v_trip.host_id = v_user_id then
    return jsonb_build_object('ok', false, 'reason', '主揪已在自己的團內');
  end if;

  if v_has_existing then
    update public.trip_members
    set status = 'joined', joined_at = now(), left_at = null
    where trip_id = p_trip_id and user_id = v_user_id;
  else
    insert into public.trip_members (trip_id, user_id, role, status)
    values (p_trip_id, v_user_id, 'member', 'joined');
  end if;

  select p.nickname into v_nickname from public.profiles p where p.id = v_user_id;
  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, coalesce(v_nickname, '新成員') || ' 已加入這個行程');

  return jsonb_build_object('ok', true);
end;
$$;

-- 回傳目前使用者是否符合各團性別條件，不提供主揪或成員的性別資料。
create or replace function public.trip_gender_matches(p_trip_ids uuid[])
returns table (trip_id uuid, meets_gender_pref boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id,
         (t.gender_pref = 'any' or exists (
           select 1
           from public.profiles me
           join public.profiles host on host.id = t.host_id
           where me.id = (select auth.uid())
             and me.gender is not null
             and host.gender is not null
             and me.gender = host.gender
         ))
  from public.trips t
  where t.id = any(coalesce(p_trip_ids, array[]::uuid[]))
    and (select auth.uid()) is not null;
$$;

revoke execute on function public.create_trip(text, text, double precision, double precision, timestamptz, integer, text, text)
  from public, anon;
revoke execute on function public.join_trip(uuid) from public, anon;
revoke execute on function public.trip_gender_matches(uuid[]) from public, anon;
grant execute on function public.create_trip(text, text, double precision, double precision, timestamptz, integer, text, text)
  to authenticated;
grant execute on function public.join_trip(uuid) to authenticated;
grant execute on function public.trip_gender_matches(uuid[]) to authenticated;
