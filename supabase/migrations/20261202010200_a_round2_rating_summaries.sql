-- A：僅公開彙總，不擴張 ratings 的單筆讀取權限。
create function public.get_rating_summaries(user_ids uuid[])
returns table (user_id uuid, avg_score numeric, rating_count bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception '請先登入' using errcode = '42501';
  end if;
  return query
    select p.id, round(avg(r.score), 1), count(r.id)
    from public.profiles p
    left join public.ratings r on r.ratee_id = p.id
    where p.id = any(coalesce(user_ids, array[]::uuid[]))
    group by p.id;
end;
$$;
revoke execute on function public.get_rating_summaries(uuid[]) from public, anon;
grant execute on function public.get_rating_summaries(uuid[]) to authenticated;
