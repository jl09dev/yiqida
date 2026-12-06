-- 隔離測試庫套用全部 migration 後執行；假資料最後 rollback。
begin;
create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end;
$$;
insert into auth.users (id,email) values
 ('cccccccc-0012-4000-a000-000000000001','chat-host@nccu.edu.tw'),
 ('cccccccc-0012-4000-a000-000000000002','chat-member@nccu.edu.tw'),
 ('cccccccc-0012-4000-a000-000000000003','chat-stranger@nccu.edu.tw');
insert into public.trips (id,host_id,pickup,destination,dest_lat,dest_lng,depart_at,max_members,status)
select ('cccccccc-0012-4000-b000-00000000000'||i)::uuid,
 'cccccccc-0012-4000-a000-000000000001','main_gate','假資料聊天'||i,25,121,now()+interval '1 hour',4,
 case i when 2 then 'completed' when 3 then 'cancelled' else 'recruiting' end
from generate_series(1,8) i;
insert into public.trip_members (trip_id,user_id,role,status)
select id,host_id,'host','joined' from public.trips where destination like '假資料聊天%';
insert into public.trip_members (trip_id,user_id,role,status,left_at)
select ('cccccccc-0012-4000-b000-00000000000'||i)::uuid,
 'cccccccc-0012-4000-a000-000000000002','member',
 case i when 2 then 'completed' when 3 then 'no_show' when 4 then 'pending' when 5 then 'left' when 6 then 'rejected' else 'joined' end,
 case when i=5 then now() else null end
from generate_series(1,7) i;
insert into public.messages (trip_id,sender_id,content,created_at)
select id,null,'舊訊息',now()-interval '1 hour' from public.trips where destination like '假資料聊天%' and right(id::text,1) <> '7';
insert into public.messages (trip_id,sender_id,content,created_at) values
 ('cccccccc-0012-4000-b000-000000000001',null,'最新訊息',now()),
 ('cccccccc-0012-4000-b000-000000000001',null,'同時間較新 ID',now());
set local role authenticated;
select set_config('request.jwt.claim.sub','cccccccc-0012-4000-a000-000000000002',true);
select pg_temp.check((select count(*)=4 from public.list_my_chats()),'只列 joined/completed/no_show，排除 pending/left/rejected/非團員');
select pg_temp.check((select last_content='同時間較新 ID' from public.list_my_chats() where right(trip_id::text,1)='1'),'最後訊息同時間依 ID 決定');
select pg_temp.check((select last_content is null and last_created_at is null from public.list_my_chats() where right(trip_id::text,1)='7'),'沒有訊息的團仍保留');
select pg_temp.check((select array_agg(right(trip_id::text,1))=array['1','7','2','3'] from public.list_my_chats()),'進行中依新訊息排序，完成與取消置底');
select set_config('request.jwt.claim.sub','cccccccc-0012-4000-a000-000000000003',true);
select pg_temp.check((select count(*)=0 from public.list_my_chats()),'非團員看不到其他團最後訊息');
reset role;
select pg_temp.check(not (select prosecdef from pg_proc where oid='public.list_my_chats()'::regprocedure),'函式使用 security invoker');
select pg_temp.check(not has_function_privilege('anon','public.list_my_chats()','execute'),'匿名者不可呼叫');
rollback;
