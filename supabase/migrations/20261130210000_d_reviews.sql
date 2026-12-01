create function public.submit_rating(p_trip_id uuid, p_ratee_id uuid, p_score integer, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or not public.is_trip_member(p_trip_id) then
    return jsonb_build_object('ok', false, 'reason', '只有團內成員可以評分');
  end if;
  if not exists (select 1 from public.trips where id = p_trip_id and status = 'completed') then
    return jsonb_build_object('ok', false, 'reason', '行程完成後才能評分');
  end if;
  if p_ratee_id = actor or not exists (
    select 1 from public.trip_members where trip_id = p_trip_id and user_id = p_ratee_id and status <> 'left'
  ) then
    return jsonb_build_object('ok', false, 'reason', '只能評分同團的其他成員');
  end if;
  if p_score is null or p_score not between 1 and 5 then
    return jsonb_build_object('ok', false, 'reason', '評分須為 1 至 5 分');
  end if;
  if p_score = 1 and (p_reason is null or p_reason not in ('未到場', '嚴重遲到', '態度不佳', '未依約分攤費用', '其他')) then
    return jsonb_build_object('ok', false, 'reason', '給 1 分時請選擇原因');
  end if;
  insert into public.ratings (trip_id, rater_id, ratee_id, score, reason)
  values (p_trip_id, actor, p_ratee_id, p_score, case when p_score = 1 then p_reason end)
  on conflict on constraint ratings_once do nothing;
  if not found then
    return jsonb_build_object('ok', false, 'reason', '你已評過這位同行者');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.submit_report(p_trip_id uuid, p_reported_id uuid, p_category text, p_description text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or not public.is_trip_member(p_trip_id) then
    return jsonb_build_object('ok', false, 'reason', '只有團內成員可以回報');
  end if;
  if p_reported_id is not null and (p_reported_id = actor or not exists (
    select 1 from public.trip_members where trip_id = p_trip_id and user_id = p_reported_id and status <> 'left'
  )) then
    return jsonb_build_object('ok', false, 'reason', '請選擇整趟行程或其他團內成員');
  end if;
  if p_category is null or p_category not in ('未到場', '遲到', '不當言行或騷擾', '費用糾紛', '安全疑慮', '其他') then
    return jsonb_build_object('ok', false, 'reason', '請選擇回報類別');
  end if;
  if p_description is null or char_length(btrim(p_description)) not between 1 and 500 then
    return jsonb_build_object('ok', false, 'reason', '請輸入 1 至 500 字的回報說明');
  end if;
  insert into public.reports (trip_id, reporter_id, reported_id, category, description)
  values (p_trip_id, actor, p_reported_id, p_category, btrim(p_description));
  return jsonb_build_object('ok', true);
end;
$$;

create function public.resolve_report(p_report_id uuid, p_decision text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'reason', '只有管理者可以處理回報');
  end if;
  if nullif(btrim(p_decision), '') is null then
    return jsonb_build_object('ok', false, 'reason', '請填寫處理決定');
  end if;
  update public.reports
     set decision = btrim(p_decision), status = 'resolved', resolved_by = auth.uid(), resolved_at = now()
   where id = p_report_id and status = 'pending';
  if not found then
    return jsonb_build_object('ok', false, 'reason', '找不到待處理的回報');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.admin_basic_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'reason', '只有管理者可以查看統計');
  end if;
  return jsonb_build_object('ok', true, 'stats', (
    select jsonb_build_object(
      'tripCount', count(*),
      'formedRate', coalesce(avg(((
        select count(*) from public.trip_members m
         where m.trip_id = t.id and m.status <> 'left'
      ) >= 2)::integer), 0),
      'completedCount', count(*) filter (where t.status = 'completed'),
      'returningUsers', (
        select count(distinct first_ride.user_id)
          from public.trip_members first_ride
          join public.trips first_trip on first_trip.id = first_ride.trip_id
         where first_ride.status = 'completed'
           and exists (
             select 1 from public.trip_members later
              where later.user_id = first_ride.user_id and later.trip_id <> first_ride.trip_id
                and later.joined_at > first_trip.depart_at
           )
      )
    ) from public.trips t
  ));
end;
$$;

revoke execute on function public.submit_rating(uuid, uuid, integer, text), public.submit_report(uuid, uuid, text, text),
  public.resolve_report(uuid, text), public.admin_basic_stats() from public, anon;
grant execute on function public.submit_rating(uuid, uuid, integer, text), public.submit_report(uuid, uuid, text, text),
  public.resolve_report(uuid, text), public.admin_basic_stats() to authenticated;
