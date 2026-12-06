-- C 問題 14：停止招募後，將真正缺席者排除出發到場檢查。
begin;
create function public.mark_no_show(p_trip_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_trip public.trips;
  v_member public.trip_members;
  v_nickname text;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入');
  end if;
  -- 與到場、出發、完成一致：先鎖行程，再鎖成員，避免同時操作。
  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', '找不到這個行程');
  end if;
  if v_trip.host_id <> auth.uid() then
    return jsonb_build_object('ok', false, 'reason', '只有主揪可以標記未到場');
  end if;
  if v_trip.status <> 'closed' then
    return jsonb_build_object('ok', false, 'reason', '只有停止招募後、出發前可以標記未到場');
  end if;
  if p_user_id = v_trip.host_id then
    return jsonb_build_object('ok', false, 'reason', '主揪不能把自己標成未到場');
  end if;
  select * into v_member from public.trip_members
    where trip_id = p_trip_id and user_id = p_user_id for update;
  if not found or v_member.status <> 'joined' or v_member.role = 'host' then
    return jsonb_build_object('ok', false, 'reason', '只能標記已加入且尚未到場的其他成員');
  end if;
  if v_member.arrived_at is not null then
    return jsonb_build_object('ok', false, 'reason', '已確認到場的成員不能標記未到場');
  end if;
  update public.trip_members set status = 'no_show'
    where trip_id = p_trip_id and user_id = p_user_id;
  insert into public.credit_events (user_id, trip_id, type)
    values (p_user_id, p_trip_id, 'no_show');
  select nickname into v_nickname from public.profiles where id = p_user_id;
  insert into public.messages (trip_id, sender_id, content)
    values (p_trip_id, null, format('%s 未到場，主揪已先出發', coalesce(nullif(v_nickname, ''), '一位成員')));
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.mark_no_show(uuid, uuid) from public, anon;
grant execute on function public.mark_no_show(uuid, uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
