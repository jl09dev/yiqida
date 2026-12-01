create or replace function public.submit_rating(p_trip_id uuid, p_ratee_id uuid, p_score integer, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or not public.is_trip_member(p_trip_id) then
    return jsonb_build_object('ok', false, 'reason', '只有團內成員可以評分');
  end if;
  if exists (
    select 1 from public.trip_members where trip_id = p_trip_id and user_id = actor and status = 'no_show'
  ) then
    return jsonb_build_object('ok', false, 'reason', '未到場的成員無法評分');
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
