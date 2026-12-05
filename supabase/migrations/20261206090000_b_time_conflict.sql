-- B 問題 15：同一個人同一時段只能在一團裡。
-- 「同時段」＝兩團出發時間相差 60 分鐘以內，且那一團是招募中、已停止招募或已出發。
-- 可以同時申請多團（join_trip 不擋）；被同意或開團時才檢查。
-- 被同意後，他在同時段其他團的申請自動撤回（pending → left），並通知那團主揪。
-- create_trip、approve_member 都先鎖定該使用者的 profile 列，
-- 讓兩位主揪同時同意同一個人（或他同時開團）時依序執行，不會兩邊都成功。

-- 內部用：找出使用者在同時段已加入（含主揪）的另一團，回傳最早的出發時間；沒有則為 null。
create function public.time_conflict_depart_at(p_user_id uuid, p_depart_at timestamptz, p_exclude_trip_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select min(t.depart_at)
  from public.trip_members m
  join public.trips t on t.id = m.trip_id
  where m.user_id = p_user_id
    and m.status = 'joined'
    and t.status in ('recruiting', 'closed', 'departed')
    and t.id is distinct from p_exclude_trip_id
    and t.depart_at between p_depart_at - interval '60 minutes' and p_depart_at + interval '60 minutes';
$$;

revoke execute on function public.time_conflict_depart_at(uuid, timestamptz, uuid) from public, anon, authenticated;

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
  v_conflict_at timestamptz;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入再開團');
  end if;

  -- 鎖定自己的 profile 列：和 approve_member 依序執行，避免同時段被同意又開團。
  perform 1 from public.profiles p
  where p.id = v_user_id and p.terms_accepted_at is not null
    and p.nickname is not null and p.gender is not null
  for update;
  if not found then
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

  v_conflict_at := public.time_conflict_depart_at(v_user_id, p_depart_at, null);
  if v_conflict_at is not null then
    return jsonb_build_object('ok', false, 'reason',
      '你在同時段已經有其他行程（'
      || to_char(v_conflict_at at time zone 'Asia/Taipei', 'FMMM"月"FMDD"日" HH24:MI')
      || '）');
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

create or replace function public.approve_member(p_trip_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
  v_member public.trip_members;
  v_member_count integer;
  v_nickname text;
  v_other record;
begin
  if (select auth.uid()) is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入');
  end if;

  select t.* into v_trip
  from public.trips t
  where t.id = p_trip_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', '找不到這個行程');
  end if;
  if v_trip.host_id <> (select auth.uid()) then
    return jsonb_build_object('ok', false, 'reason', '只有主揪可以同意申請');
  end if;
  if v_trip.status <> 'recruiting' then
    return jsonb_build_object('ok', false, 'reason', '這個團已停止招募');
  end if;
  if v_trip.depart_at <= now() then
    return jsonb_build_object('ok', false, 'reason', '出發時間已過');
  end if;

  -- 鎖定申請者的 profile 列：同一個人同時被兩團同意時依序執行，
  -- 後執行的那團會看到前一團已同意（並已把這筆申請自動撤回）。
  perform 1 from public.profiles p where p.id = p_user_id for update;

  select m.* into v_member
  from public.trip_members m
  where m.trip_id = p_trip_id and m.user_id = p_user_id
  for update;

  if not found or v_member.status <> 'pending' then
    return jsonb_build_object('ok', false, 'reason', '這筆申請已經處理過或已撤回');
  end if;

  select count(*) into v_member_count
  from public.trip_members m
  where m.trip_id = p_trip_id and m.status = 'joined';
  if v_member_count >= v_trip.max_members then
    return jsonb_build_object('ok', false, 'reason', '名額已滿');
  end if;

  if public.time_conflict_depart_at(p_user_id, v_trip.depart_at, p_trip_id) is not null then
    return jsonb_build_object('ok', false, 'reason', '對方在同時段已經有其他行程');
  end if;

  update public.trip_members
  set status = 'joined', joined_at = now()
  where trip_id = p_trip_id and user_id = p_user_id;

  select p.nickname into v_nickname from public.profiles p where p.id = p_user_id;
  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, coalesce(v_nickname, '新成員') || ' 已加入這個行程');

  -- 同時段其他團的申請自動撤回，並在那團聊天室通知主揪。
  for v_other in
    update public.trip_members m
    set status = 'left', left_at = now()
    from public.trips t
    where t.id = m.trip_id
      and m.user_id = p_user_id
      and m.status = 'pending'
      and m.trip_id <> p_trip_id
      and t.status in ('recruiting', 'closed', 'departed')
      and t.depart_at between v_trip.depart_at - interval '60 minutes' and v_trip.depart_at + interval '60 minutes'
    returning m.trip_id
  loop
    insert into public.messages (trip_id, sender_id, content)
    values (v_other.trip_id, null, coalesce(v_nickname, '申請者') || ' 已加入其他行程，申請已自動撤回');
  end loop;

  return jsonb_build_object('ok', true);
end;
$$;
