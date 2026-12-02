-- 僅供已套用 migration 的隔離測試資料庫；假資料與測試變更最後 rollback。
begin;
create or replace function pg_temp.assert_true(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end;
$$;
insert into auth.users (id, email) values
  ('cccccccc-0000-4000-a000-000000000001', 'pending-host@nccu.edu.tw'),
  ('cccccccc-0000-4000-a000-000000000002', 'pending-member@nccu.edu.tw'),
  ('cccccccc-0000-4000-a000-000000000003', 'pending-applicant@nccu.edu.tw'),
  ('cccccccc-0000-4000-a000-000000000004', 'pending-left@nccu.edu.tw');
insert into public.trips (id,host_id,pickup,destination,dest_lat,dest_lng,depart_at,max_members,status)
select ('cccccccc-0000-4000-b000-00000000000' || i)::uuid,
 'cccccccc-0000-4000-a000-000000000001'::uuid, 'main_gate', '測試',25,121,now()+interval '1 day',4,
 case when i = 3 then 'departed' when i = 4 then 'closed' else 'recruiting' end
from generate_series(1,4) i;
insert into public.trip_members (trip_id,user_id,role,status,left_at)
select t.id,u.id,case when right(u.id::text,1)='1' then 'host' else 'member' end,
 case right(u.id::text,1) when '3' then 'pending' when '4' then 'left' else 'joined' end,
 case when right(u.id::text,1)='4' then now() else null end
from public.trips t cross join auth.users u where t.destination='測試';
set local role authenticated;
select set_config('request.jwt.claim.sub','cccccccc-0000-4000-a000-000000000002',true);
select pg_temp.assert_true((public.close_recruiting('cccccccc-0000-4000-b000-000000000001')->>'ok')::boolean = false,'非主揪不能停招');
select pg_temp.assert_true((public.cancel_trip('cccccccc-0000-4000-b000-000000000002')->>'ok')::boolean = false,'非主揪不能取消');
select pg_temp.assert_true((public.complete_trip('cccccccc-0000-4000-b000-000000000003',array[]::uuid[])->>'ok')::boolean = false,'非主揪不能完成');
select pg_temp.assert_true((select count(*)=4 from public.trip_members where user_id='cccccccc-0000-4000-a000-000000000003' and status='pending'),'失敗操作不更動 pending');
select set_config('request.jwt.claim.sub','cccccccc-0000-4000-a000-000000000001',true);
select pg_temp.assert_true((public.close_recruiting('cccccccc-0000-4000-b000-000000000001')->>'ok')::boolean,'主揪停招成功');
select pg_temp.assert_true((select status='rejected' and left_at is null from public.trip_members where trip_id='cccccccc-0000-4000-b000-000000000001' and user_id='cccccccc-0000-4000-a000-000000000003'),'停招結束 pending，不冒充退出');
select pg_temp.assert_true((select count(*)=2 from public.trip_members where trip_id='cccccccc-0000-4000-b000-000000000001' and status='joined'),'停招保留已加入成員');
select pg_temp.assert_true((select count(*)=2 from public.messages where trip_id='cccccccc-0000-4000-b000-000000000001'),'停招與結束申請都有系統訊息');
select pg_temp.assert_true((public.cancel_trip('cccccccc-0000-4000-b000-000000000001')->>'ok')::boolean,'停招後仍可取消');
select pg_temp.assert_true((select count(*)=3 from public.messages where trip_id='cccccccc-0000-4000-b000-000000000001'),'沒有 pending 時不重複新增申請結束訊息');
select pg_temp.assert_true((public.cancel_trip('cccccccc-0000-4000-b000-000000000002')->>'ok')::boolean,'招募中取消成功');
select pg_temp.assert_true((select status='rejected' from public.trip_members where trip_id='cccccccc-0000-4000-b000-000000000002' and user_id='cccccccc-0000-4000-a000-000000000003'),'取消結束 pending');
select pg_temp.assert_true((public.complete_trip('cccccccc-0000-4000-b000-000000000004',array[]::uuid[])->>'ok')::boolean = false,'未出發不可完成');
select pg_temp.assert_true((select status='pending' from public.trip_members where trip_id='cccccccc-0000-4000-b000-000000000004' and user_id='cccccccc-0000-4000-a000-000000000003'),'非法狀態不更動申請');
select pg_temp.assert_true((public.complete_trip('cccccccc-0000-4000-b000-000000000003',array['cccccccc-0000-4000-a000-000000000001']::uuid[])->>'ok')::boolean = false,'仍拒絕主揪自列未到場');
select pg_temp.assert_true((public.complete_trip('cccccccc-0000-4000-b000-000000000003',array['cccccccc-0000-4000-a000-000000000002']::uuid[])->>'ok')::boolean,'完成舊版有殘留申請的已出發行程');
select pg_temp.assert_true((select status='rejected' from public.trip_members where trip_id='cccccccc-0000-4000-b000-000000000003' and user_id='cccccccc-0000-4000-a000-000000000003'),'完成時結束殘留 pending');
select pg_temp.assert_true((select status='completed' from public.trip_members where trip_id='cccccccc-0000-4000-b000-000000000003' and user_id='cccccccc-0000-4000-a000-000000000001'),'主揪完成搭乘');
select pg_temp.assert_true((select status='no_show' from public.trip_members where trip_id='cccccccc-0000-4000-b000-000000000003' and user_id='cccccccc-0000-4000-a000-000000000002'),'勾選成員仍為未到場');
-- 信用紀錄 RLS 只允許本人及管理者讀取；使用測試管理連線核對全體數量。
reset role;
select pg_temp.assert_true((select count(*)=1 from public.credit_events where trip_id in (select id from public.trips where destination='測試')),'只有未到場寫信用紀錄，結束申請不寫');
select pg_temp.assert_true((select count(*)=4 from public.trip_members where user_id='cccccccc-0000-4000-a000-000000000004' and status='left' and left_at is not null),'保留原本已退出成員');
set local role authenticated;
select pg_temp.assert_true((public.complete_trip('cccccccc-0000-4000-b000-000000000003',array[]::uuid[])->>'ok')::boolean = false,'重複完成被拒絕');
rollback;
