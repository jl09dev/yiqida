-- C：團內行程狀態操作。所有狀態與成員寫入都在資料庫交易中完成。

create function public.close_recruiting(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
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
  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, '主揪已停止招募');
  return jsonb_build_object('ok', true);
end;
$$;

create function public.depart_trip(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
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
    return jsonb_build_object('ok', false, 'reason', '只有主揪可以標記出發');
  end if;
  if v_trip.status <> 'closed' then
    return jsonb_build_object('ok', false, 'reason', '請先停止招募，再標記出發');
  end if;

  update public.trips set status = 'departed' where id = p_trip_id;
  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, '主揪已標記出發，一路順風！');
  return jsonb_build_object('ok', true);
end;
$$;

create function public.complete_trip(p_trip_id uuid, p_no_show_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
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

  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, '行程已完成，記得互評喔');
  return jsonb_build_object('ok', true);
end;
$$;

create function public.cancel_trip(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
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
  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, '主揪已取消行程');
  return jsonb_build_object('ok', true);
end;
$$;

create function public.leave_trip(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips;
  v_member public.trip_members;
  v_nickname text;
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
  if v_trip.status not in ('recruiting', 'closed') then
    return jsonb_build_object('ok', false, 'reason', '出發後不能退出');
  end if;

  select * into v_member
    from public.trip_members
   where trip_id = p_trip_id
     and user_id = auth.uid()
   for update;

  if not found or v_member.status <> 'joined' then
    return jsonb_build_object('ok', false, 'reason', '你不在這個團內');
  end if;
  if v_member.role = 'host' then
    return jsonb_build_object('ok', false, 'reason', '主揪不能退出，只能取消整個行程');
  end if;

  update public.trip_members
     set status = 'left',
         left_at = now()
   where trip_id = p_trip_id
     and user_id = auth.uid();

  if v_trip.status = 'closed' then
    insert into public.credit_events (user_id, trip_id, type)
    values (auth.uid(), p_trip_id, 'left_after_close');
  end if;

  select coalesce(nullif(btrim(p.nickname), ''), '成員')
    into v_nickname
    from public.profiles p
   where p.id = auth.uid();

  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, v_nickname || ' 退出了行程');
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.close_recruiting(uuid),
  public.depart_trip(uuid),
  public.complete_trip(uuid, uuid[]),
  public.cancel_trip(uuid),
  public.leave_trip(uuid)
  from public, anon;

grant execute on function public.close_recruiting(uuid),
  public.depart_trip(uuid),
  public.complete_trip(uuid, uuid[]),
  public.cancel_trip(uuid),
  public.leave_trip(uuid)
  to authenticated;
