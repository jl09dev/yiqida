-- 隔離資料庫套用全部 migration 後執行；只用假資料，最後 rollback。
begin;
create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end;
$$;
insert into auth.users (id,email) values
 ('cccccccc-0014-4000-a000-000000000001','no-show-host@nccu.edu.tw'),
 ('cccccccc-0014-4000-a000-000000000002','no-show-arrived@nccu.edu.tw'),
 ('cccccccc-0014-4000-a000-000000000003','no-show-absent@nccu.edu.tw'),
 ('cccccccc-0014-4000-a000-000000000004','no-show-pending@nccu.edu.tw');
update public.profiles set nickname='缺席測試者' where id='cccccccc-0014-4000-a000-000000000003';
insert into public.trips (id,host_id,pickup,destination,dest_lat,dest_lng,depart_at,max_members,status)
select ('cccccccc-0014-4000-b000-00000000000'||i)::uuid,
 'cccccccc-0014-4000-a000-000000000001','main_gate','未到場測試',25,121,now()+interval '1 hour',4,
 case i when 2 then 'recruiting' when 3 then 'departed' when 4 then 'completed' when 5 then 'cancelled' else 'closed' end
from generate_series(1,5) i;
insert into public.trip_members (trip_id,user_id,role,status,arrived_at,arrived_by)
select t.id,u.id,case right(u.id::text,1) when '1' then 'host' else 'member' end,
 case right(u.id::text,1) when '4' then 'pending' else 'joined' end,
 case when right(u.id::text,1) in ('1','2') then now() end,
 case when right(u.id::text,1) in ('1','2') then 'host' end
from public.trips t cross join auth.users u where t.destination='未到場測試';
set local role authenticated;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.check(public.mark_no_show(null,null)->>'reason'='請先登入','無登入身分被拒');
select set_config('request.jwt.claim.sub','cccccccc-0014-4000-a000-000000000002',true);
select pg_temp.check((public.mark_no_show('cccccccc-0014-4000-b000-000000000001','cccccccc-0014-4000-a000-000000000003')->>'ok')::boolean=false,'非主揪被拒');
select set_config('request.jwt.claim.sub','cccccccc-0014-4000-a000-000000000001',true);
select pg_temp.check((public.mark_no_show(null,null)->>'ok')::boolean=false,'不存在行程被拒');
select pg_temp.check((public.mark_no_show(('cccccccc-0014-4000-b000-00000000000'||i)::uuid,'cccccccc-0014-4000-a000-000000000003')->>'ok')::boolean=false,'招募中／出發／完成／取消均被拒') from generate_series(2,5) i;
select pg_temp.check(public.mark_no_show('cccccccc-0014-4000-b000-000000000001','cccccccc-0014-4000-a000-000000000001')->>'reason'='主揪不能把自己標成未到場','主揪不能標自己');
select pg_temp.check((public.mark_no_show('cccccccc-0014-4000-b000-000000000001','cccccccc-0014-4000-a000-000000000002')->>'ok')::boolean=false,'已到場者被拒');
select pg_temp.check((public.mark_no_show('cccccccc-0014-4000-b000-000000000001','cccccccc-0014-4000-a000-000000000004')->>'ok')::boolean=false,'pending 被拒');
select pg_temp.check((public.mark_no_show('cccccccc-0014-4000-b000-000000000001',null)->>'ok')::boolean=false,'無效對象被拒');
select pg_temp.check((public.depart_trip('cccccccc-0014-4000-b000-000000000001')->>'ok')::boolean=false,'三人團有缺席者時仍不能出發');
select pg_temp.check((public.mark_no_show('cccccccc-0014-4000-b000-000000000001','cccccccc-0014-4000-a000-000000000003')->>'ok')::boolean,'主揪標缺席者成功');
select pg_temp.check((select status='no_show' and arrived_at is null from public.trip_members where trip_id='cccccccc-0014-4000-b000-000000000001' and user_id='cccccccc-0014-4000-a000-000000000003'),'狀態更新且不偽造到場');
select pg_temp.check((select count(*)=1 from public.messages where trip_id='cccccccc-0014-4000-b000-000000000001' and sender_id is null and content='缺席測試者 未到場，主揪已先出發'),'系統訊息包含暱稱且只一則');
select pg_temp.check((public.mark_no_show('cccccccc-0014-4000-b000-000000000001','cccccccc-0014-4000-a000-000000000003')->>'ok')::boolean=false,'重複標記被拒');
select pg_temp.check((public.confirm_arrival('cccccccc-0014-4000-b000-000000000001','cccccccc-0014-4000-a000-000000000003')->>'ok')::boolean=false,'本版不提供反悔恢復');
select set_config('request.jwt.claim.sub','cccccccc-0014-4000-a000-000000000003',true);
select pg_temp.check((public.check_in_arrival('cccccccc-0014-4000-b000-000000000001',24.987417,121.575920)->>'ok')::boolean=false,'被標者不能再次定位到場');
select pg_temp.check((select count(*)=1 from public.credit_events where trip_id='cccccccc-0014-4000-b000-000000000001' and type='no_show'),'一次信用紀錄');
select set_config('request.jwt.claim.sub','cccccccc-0014-4000-a000-000000000001',true);
select pg_temp.check((public.depart_trip('cccccccc-0014-4000-b000-000000000001')->>'ok')::boolean,'剩餘兩位到場後可出發，depart_trip 不需修改');
select pg_temp.check((public.complete_trip('cccccccc-0014-4000-b000-000000000001',array[]::uuid[])->>'ok')::boolean,'完成行程照常成功');
select pg_temp.check((select status='no_show' from public.trip_members where trip_id='cccccccc-0014-4000-b000-000000000001' and user_id='cccccccc-0014-4000-a000-000000000003'),'完成不覆寫原 no_show');
select pg_temp.check((public.submit_rating('cccccccc-0014-4000-b000-000000000001','cccccccc-0014-4000-a000-000000000003',1,'未到場')->>'ok')::boolean,'其他成員可評缺席者');
select pg_temp.check((public.submit_report('cccccccc-0014-4000-b000-000000000001','cccccccc-0014-4000-a000-000000000003','未到場','假資料測試')->>'ok')::boolean,'其他成員可回報缺席者');
select set_config('request.jwt.claim.sub','cccccccc-0014-4000-a000-000000000003',true);
select pg_temp.check(public.submit_rating('cccccccc-0014-4000-b000-000000000001','cccccccc-0014-4000-a000-000000000001',5,null)->>'reason'='未到場的成員無法評分','被標者不能評分');
select pg_temp.check((select count(*)=1 from public.credit_events where trip_id='cccccccc-0014-4000-b000-000000000001' and type='no_show'),'完成不重複寫信用紀錄');
reset role;
select pg_temp.check(not has_function_privilege('anon','public.mark_no_show(uuid,uuid)','execute'),'匿名角色無 execute');
select pg_temp.check((select prosecdef and array_to_string(proconfig,',') like '%search_path=""%' from pg_proc where oid='public.mark_no_show(uuid,uuid)'::regprocedure),'definer 與空 search_path');
rollback;
