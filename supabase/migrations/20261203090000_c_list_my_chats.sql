-- 每團只讀最後一則訊息，保留既有 RLS，不接受其他使用者 ID。
create function public.list_my_chats()
returns table (
  trip_id uuid, destination text, depart_at timestamptz, status text,
  last_content text, last_created_at timestamptz, updated_at timestamptz
)
language sql stable security invoker set search_path = ''
as $$
  select t.id, t.destination, t.depart_at, t.status,
         last_message.content, last_message.created_at,
         coalesce(last_message.created_at, t.created_at)
  from public.trip_members mine
  join public.trips t on t.id = mine.trip_id
  left join lateral (
    select m.content, m.created_at
    from public.messages m where m.trip_id = t.id
    order by m.created_at desc, m.id desc limit 1
  ) last_message on true
  where mine.user_id = (select auth.uid())
    and mine.status in ('joined', 'completed', 'no_show')
  order by case when t.status in ('completed', 'cancelled') then 1 else 0 end,
           coalesce(last_message.created_at, t.created_at) desc, t.id;
$$;
revoke all on function public.list_my_chats() from public, anon;
grant execute on function public.list_my_chats() to authenticated;
notify pgrst, 'reload schema';
