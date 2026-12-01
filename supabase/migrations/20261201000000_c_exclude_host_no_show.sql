-- C：在任何寫入前拒絕將主揪列為未到場，直接呼叫 RPC 也無法繞過。

create or replace function public.complete_trip(p_trip_id uuid, p_no_show_ids uuid[])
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

  insert into public.messages (trip_id, sender_id, content)
  values (p_trip_id, null, '行程已完成，記得互評喔');
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.complete_trip(uuid, uuid[]) from public, anon;
grant execute on function public.complete_trip(uuid, uuid[]) to authenticated;
