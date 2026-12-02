create function public.record_route_point(trip_id uuid, lat double precision, lng double precision, consent boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  trip public.trips%rowtype;
  recorded timestamptz;
begin
  if actor is null or consent is distinct from true then
    return jsonb_build_object('ok', false, 'reason', '請先同意分享位置');
  end if;
  if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 then
    return jsonb_build_object('ok', false, 'reason', '定位座標無效');
  end if;

  select t.* into trip from public.trips t where t.id = $1 and t.host_id = actor for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', '只有主揪可以分享位置');
  end if;
  if trip.status <> 'departed' then
    return jsonb_build_object('ok', false, 'reason', '只有行程進行中可以分享位置');
  end if;

  recorded := clock_timestamp();
  if exists (
    select 1 from public.trip_route_points p
    where p.trip_id = $1 and p.recorded_at > recorded - interval '10 seconds'
  ) then
    return jsonb_build_object('ok', false, 'reason', '定位更新太頻繁');
  end if;

  insert into public.trip_route_points (trip_id, latitude, longitude, recorded_at)
  values ($1, lat, lng, recorded);
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.record_route_point(uuid, double precision, double precision, boolean) from public, anon;
grant execute on function public.record_route_point(uuid, double precision, double precision, boolean) to authenticated;
