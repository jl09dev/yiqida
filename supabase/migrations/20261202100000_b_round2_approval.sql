-- B 第二輪：加團改成「申請 → 主揪同意或拒絕」。
-- 申請（pending）不佔名額；名額在主揪同意當下才鎖定行程列檢查。
-- 撤回申請：pending → left（保留紀錄，left_at 記錄撤回時間），之後可以再申請。
-- 被拒絕（rejected）的人不能再申請同一團。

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
  v_has_existing boolean := false;
  v_member_count integer;
  v_user_gender text;
  v_host_gender text;
  v_nickname text;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入再申請');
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
  if v_trip.host_id = v_user_id then
    return jsonb_build_object('ok', false, 'reason', '主揪已在自己的團內');
  end if;

  select m.* into v_existing
  from public.trip_members m
  where m.trip_id = p_trip_id and m.user_id = v_user_id;
  v_has_existing := found;

  -- 重複送出：已在團內或已在申請中，不新增第二筆。
  if v_has_existing and v_existing.status in ('pending', 'joined', 'completed', 'no_show') then
    return jsonb_build_object('ok', true);
  end if;
  if v_has_existing and v_existing.status = 'rejected' then
    return jsonb_build_object('ok', false, 'reason', '主揪未同意這次申請，無法再次申請');
  end if;

  if v_trip.status <> 'recruiting' then
    return jsonb_build_object('ok', false, 'reason', '這個團已停止招募');
  end if;
  if v_trip.depart_at <= now() then
    return jsonb_build_object('ok', false, 'reason', '出發時間已過');
  end if;

  -- 滿團不接受新申請；同意時會再檢查一次。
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

  if v_has_existing then
    -- 之前退出或撤回過：重新申請。
    update public.trip_members
    set status = 'pending', joined_at = now(), left_at = null
    where trip_id = p_trip_id and user_id = v_user_id;
  else
    insert into public.trip_members (trip_id, user_id, role, status)
    values (p_trip_id, v_user_id, 'member', 'pending');
  end if;

  select p.nickname into v_nickname from public.profiles p where p.id = v_user_id;
  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, coalesce(v_nickname, '有人') || ' 申請加入，主揪可到行程明細查看');

  return jsonb_build_object('ok', true);
end;
$$;

create function public.approve_member(p_trip_id uuid, p_user_id uuid)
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

  update public.trip_members
  set status = 'joined', joined_at = now()
  where trip_id = p_trip_id and user_id = p_user_id;

  select p.nickname into v_nickname from public.profiles p where p.id = p_user_id;
  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, coalesce(v_nickname, '新成員') || ' 已加入這個行程');

  return jsonb_build_object('ok', true);
end;
$$;

create function public.reject_member(p_trip_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
  v_member public.trip_members;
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
    return jsonb_build_object('ok', false, 'reason', '只有主揪可以拒絕申請');
  end if;

  select m.* into v_member
  from public.trip_members m
  where m.trip_id = p_trip_id and m.user_id = p_user_id
  for update;

  if not found or v_member.status <> 'pending' then
    return jsonb_build_object('ok', false, 'reason', '這筆申請已經處理過或已撤回');
  end if;

  update public.trip_members
  set status = 'rejected'
  where trip_id = p_trip_id and user_id = p_user_id;

  return jsonb_build_object('ok', true);
end;
$$;

create function public.withdraw_application(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_member public.trip_members;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入');
  end if;

  perform 1 from public.trips t where t.id = p_trip_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', '找不到這個行程');
  end if;

  select m.* into v_member
  from public.trip_members m
  where m.trip_id = p_trip_id and m.user_id = v_user_id
  for update;

  if not found or v_member.status <> 'pending' then
    return jsonb_build_object('ok', false, 'reason', '目前沒有可以撤回的申請');
  end if;

  update public.trip_members
  set status = 'left', left_at = now()
  where trip_id = p_trip_id and user_id = v_user_id;

  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.join_trip(uuid),
  public.approve_member(uuid, uuid),
  public.reject_member(uuid, uuid),
  public.withdraw_application(uuid)
  from public, anon;
grant execute on function public.join_trip(uuid),
  public.approve_member(uuid, uuid),
  public.reject_member(uuid, uuid),
  public.withdraw_application(uuid)
  to authenticated;
