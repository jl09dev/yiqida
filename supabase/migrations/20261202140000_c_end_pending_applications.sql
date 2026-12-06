-- C：停止招募／取消時結束 pending；完成時也處理舊版已出發行程的殘留申請。
-- 依 A 的 round3-fixes 任務採 rejected；維持交易、主揪權限及列鎖，不影響信用紀錄。
begin;
create or replace function public.close_recruiting(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
  v_pending_count integer;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入');
  end if;

  select * into v_trip
    from public.trips
   where id = p_trip_id
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', '找不到這個行程');
  end if;
  if v_trip.host_id <> auth.uid() then
    return jsonb_build_object('ok', false, 'reason', '只有主揪可以停止招募');
  end if;
  if v_trip.status <> 'recruiting' then
    return jsonb_build_object('ok', false, 'reason', '目前狀態不能停止招募');
  end if;

  update public.trips set status = 'closed' where id = p_trip_id;
  -- 結束尚未獲核准的申請；不觸碰已加入成員，也不新增信用紀錄。
  update public.trip_members set status = 'rejected'
   where trip_id = p_trip_id and status = 'pending';
  get diagnostics v_pending_count = row_count;
  if v_pending_count > 0 then
    insert into public.messages (trip_id, sender_id, content)
    values (p_trip_id, null, format('行程已不再接受申請，%s 筆待處理申請已結束', v_pending_count));
  end if;

  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, '主揪已停止招募');
  return jsonb_build_object('ok', true);
end;
$$;


create or replace function public.cancel_trip(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
  v_pending_count integer;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入');
  end if;

  select * into v_trip
    from public.trips
   where id = p_trip_id
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', '找不到這個行程');
  end if;
  if v_trip.host_id <> auth.uid() then
    return jsonb_build_object('ok', false, 'reason', '只有主揪可以取消行程');
  end if;
  if v_trip.status not in ('recruiting', 'closed') then
    return jsonb_build_object('ok', false, 'reason', '出發後不能取消行程');
  end if;

  update public.trips set status = 'cancelled' where id = p_trip_id;
  -- 結束尚未獲核准的申請；不觸碰已加入成員，也不新增信用紀錄。
  update public.trip_members set status = 'rejected'
   where trip_id = p_trip_id and status = 'pending';
  get diagnostics v_pending_count = row_count;
  if v_pending_count > 0 then
    insert into public.messages (trip_id, sender_id, content)
    values (p_trip_id, null, format('行程已不再接受申請，%s 筆待處理申請已結束', v_pending_count));
  end if;

  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, '主揪已取消行程');
  return jsonb_build_object('ok', true);
end;
$$;


create or replace function public.complete_trip(p_trip_id uuid, p_no_show_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
  v_pending_count integer;
  v_no_show_ids uuid[] := coalesce(p_no_show_ids, array[]::uuid[]);
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入');
  end if;

  select * into v_trip
    from public.trips
   where id = p_trip_id
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', '找不到這個行程');
  end if;
  if v_trip.host_id <> auth.uid() then
    return jsonb_build_object('ok', false, 'reason', '只有主揪可以標記完成');
  end if;
  if v_trip.status <> 'departed' then
    return jsonb_build_object('ok', false, 'reason', '要先標記出發，才能標記完成');
  end if;
  if v_trip.host_id = any(v_no_show_ids) then
    return jsonb_build_object('ok', false, 'reason', '主揪不能把自己標成未到場');
  end if;
  if exists (
    select 1
      from unnest(v_no_show_ids) as no_show(user_id)
      left join public.trip_members m
        on m.trip_id = p_trip_id
       and m.user_id = no_show.user_id
       and m.status = 'joined'
     where m.user_id is null
  ) then
    return jsonb_build_object('ok', false, 'reason', '未到場名單包含不在團內的成員');
  end if;

  update public.trips set status = 'completed' where id = p_trip_id;
  update public.trip_members
     set status = case when user_id = any(v_no_show_ids) then 'no_show' else 'completed' end
   where trip_id = p_trip_id
     and status = 'joined';

  insert into public.credit_events (user_id, trip_id, type)
  select distinct no_show.user_id, p_trip_id, 'no_show'
    from unnest(v_no_show_ids) as no_show(user_id);

  -- 結束尚未獲核准的申請；不觸碰已加入成員，也不新增信用紀錄。
  update public.trip_members set status = 'rejected'
   where trip_id = p_trip_id and status = 'pending';
  get diagnostics v_pending_count = row_count;
  if v_pending_count > 0 then
    insert into public.messages (trip_id, sender_id, content)
    values (p_trip_id, null, format('行程已不再接受申請，%s 筆待處理申請已結束', v_pending_count));
  end if;

  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, '行程已完成，記得互評喔');
  return jsonb_build_object('ok', true);
end;
$$;

-- 一併修復部署前已停止招募／出發／結束的行程，避免舊申請仍永遠等待核准。
-- 與 B 的核准／撤回流程一樣先鎖行程，再更新成員。
do $$
declare
  v_trip_id uuid;
  v_count integer;
begin
  for v_trip_id in
    select t.id from public.trips t
     where t.status in ('closed', 'departed', 'completed', 'cancelled')
       and exists (select 1 from public.trip_members m where m.trip_id = t.id and m.status = 'pending')
     for update of t
  loop
    update public.trip_members set status = 'rejected'
     where trip_id = v_trip_id and status = 'pending';
    get diagnostics v_count = row_count;
    if v_count > 0 then
      insert into public.messages (trip_id, sender_id, content)
      values (v_trip_id, null, format('行程已不再接受申請，%s 筆待處理申請已結束', v_count));
    end if;
  end loop;
end;
$$;

revoke execute on function public.close_recruiting(uuid), public.cancel_trip(uuid), public.complete_trip(uuid, uuid[]) from public, anon;
grant execute on function public.close_recruiting(uuid), public.cancel_trip(uuid), public.complete_trip(uuid, uuid[]) to authenticated;
notify pgrst, 'reload schema';
commit;
