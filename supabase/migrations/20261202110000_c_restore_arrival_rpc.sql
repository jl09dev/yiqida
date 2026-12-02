-- C：修復部署環境缺少到場 RPC（PGRST202）或 schema cache 未更新。
-- 前置：A 的 20261202010000_a_round2_members_arrival.sql 已套用。
-- 可重複執行；重建 RPC 不變更既有行程／到場紀錄，半徑維持 150 公尺。
begin;
create or replace function public.check_in_arrival(p_trip_id uuid, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_trip public.trips;
  v_member public.trip_members;
  v_pickup public.pickup_locations;
  v_distance double precision;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入');
  end if;
  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', '找不到這個行程');
  end if;
  select * into v_member from public.trip_members
    where trip_id = p_trip_id and user_id = auth.uid() for update;
  if not found or v_member.status <> 'joined' then
    return jsonb_build_object('ok', false, 'reason', '只有已加入的成員可以打卡');
  end if;
  if v_trip.status <> 'closed' then
    return jsonb_build_object('ok', false, 'reason', '只有停止招募後、出發前可以確認到場');
  end if;
  if p_lat is null or p_lng is null or not (p_lat between -90 and 90) or not (p_lng between -180 and 180) then
    return jsonb_build_object('ok', false, 'reason', '定位座標無效，請重新定位');
  end if;
  if v_member.arrived_at is not null then
    return jsonb_build_object('ok', true);
  end if;
  select * into v_pickup from public.pickup_locations where id = v_trip.pickup;
  if not found then
    return jsonb_build_object('ok', false, 'reason', '尚未設定上車點座標，請主揪手動確認');
  end if;
  -- Haversine：球面距離，半徑 6,371,000 公尺；夾住浮點誤差。
  v_distance := 12742000 * asin(sqrt(least(1.0, greatest(0.0,
    power(sin(radians(p_lat - v_pickup.latitude) / 2), 2)
    + cos(radians(v_pickup.latitude)) * cos(radians(p_lat))
      * power(sin(radians(p_lng - v_pickup.longitude) / 2), 2)
  ))));
  if v_distance > 150 then
    return jsonb_build_object('ok', false, 'reason',
      format('距離上車點約 %s 公尺，請走近一點或請主揪手動確認', round(v_distance)::integer));
  end if;
  update public.trip_members set arrived_at = now(), arrived_by = 'gps'
    where trip_id = p_trip_id and user_id = auth.uid();
  insert into public.messages (trip_id, sender_id, content) values (p_trip_id, null, '有成員已透過定位確認到場');
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.confirm_arrival(p_trip_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_trip public.trips;
  v_member public.trip_members;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入');
  end if;
  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', '找不到這個行程');
  end if;
  if v_trip.host_id <> auth.uid() then
    return jsonb_build_object('ok', false, 'reason', '只有主揪可以手動確認到場');
  end if;
  if v_trip.status <> 'closed' then
    return jsonb_build_object('ok', false, 'reason', '只有停止招募後、出發前可以確認到場');
  end if;
  select * into v_member from public.trip_members
    where trip_id = p_trip_id and user_id = p_user_id for update;
  if not found or v_member.status <> 'joined' then
    return jsonb_build_object('ok', false, 'reason', '只能確認已加入的成員到場');
  end if;
  if v_member.arrived_at is not null then
    return jsonb_build_object('ok', true);
  end if;
  update public.trip_members set arrived_at = now(), arrived_by = 'host'
    where trip_id = p_trip_id and user_id = p_user_id;
  insert into public.messages (trip_id, sender_id, content) values (p_trip_id, null, '主揪已手動確認一位成員到場');
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.depart_trip(p_trip_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_trip public.trips;
  v_missing integer;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', '請先登入');
  end if;
  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', '找不到這個行程');
  end if;
  if v_trip.host_id <> auth.uid() then
    return jsonb_build_object('ok', false, 'reason', '只有主揪可以標記出發');
  end if;
  if v_trip.status <> 'closed' then
    return jsonb_build_object('ok', false, 'reason', '請先停止招募，再標記出發');
  end if;
  if not exists (select 1 from public.trip_members where trip_id = p_trip_id and user_id = v_trip.host_id and status = 'joined') then
    return jsonb_build_object('ok', false, 'reason', '找不到已加入的主揪，無法出發');
  end if;
  select count(*) into v_missing from public.trip_members
    where trip_id = p_trip_id and status = 'joined' and arrived_at is null;
  if v_missing > 0 then
    return jsonb_build_object('ok', false, 'reason', format('還有 %s 人未到場', v_missing));
  end if;
  update public.trips set status = 'departed' where id = p_trip_id;
  insert into public.messages (trip_id, sender_id, content) values (p_trip_id, null, '主揪已標記出發，一路順風！');
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.check_in_arrival(uuid, double precision, double precision), public.confirm_arrival(uuid, uuid), public.depart_trip(uuid) from public, anon;
grant execute on function public.check_in_arrival(uuid, double precision, double precision), public.confirm_arrival(uuid, uuid), public.depart_trip(uuid) to authenticated;
-- 交易提交後通知 PostgREST 重新載入函式簽章。
notify pgrst, 'reload schema';
commit;
