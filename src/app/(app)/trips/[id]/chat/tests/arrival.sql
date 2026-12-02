-- 對已套用 migration 的隔離測試資料庫執行：psql -v ON_ERROR_STOP=1 -f arrival.sql
-- 使用假資料，所有 fixture 與狀態變更最後 rollback；不要在正式環境執行。
begin;
create function pg_temp.assert_true(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end;
$$;
insert into auth.users (id, email) values
  ('cccccccc-0000-4000-a000-000000000001', 'arrival-host@nccu.edu.tw'),
  ('cccccccc-0000-4000-a000-000000000002', 'arrival-member@nccu.edu.tw'),
  ('cccccccc-0000-4000-a000-000000000003', 'arrival-pending@nccu.edu.tw');
insert into public.trips (id, host_id, pickup, destination, dest_lat, dest_lng, depart_at, max_members, status) values
  ('cccccccc-0000-4000-b000-000000000001', 'cccccccc-0000-4000-a000-000000000001', 'main_gate', '測試目的地', 25, 121, now() + interval '1 day', 4, 'closed');
insert into public.trip_members (trip_id, user_id, role, status) values
  ('cccccccc-0000-4000-b000-000000000001', 'cccccccc-0000-4000-a000-000000000001', 'host', 'joined'),
  ('cccccccc-0000-4000-b000-000000000001', 'cccccccc-0000-4000-a000-000000000002', 'member', 'joined'),
  ('cccccccc-0000-4000-b000-000000000001', 'cccccccc-0000-4000-a000-000000000003', 'member', 'pending');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-a000-000000000001', true);
select pg_temp.assert_true(public.depart_trip('cccccccc-0000-4000-b000-000000000001')->>'reason' = '還有 2 人未到場', '未全員到場，含主揪；pending 不計入');
select pg_temp.assert_true(not has_table_privilege('authenticated', 'public.trip_members', 'UPDATE'), '不能直接修改到場欄位');
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-a000-000000000003', true);
select pg_temp.assert_true((public.check_in_arrival('cccccccc-0000-4000-b000-000000000001', 24.987417, 121.575920)->>'ok')::boolean = false, 'pending 不可打卡');
select pg_temp.assert_true((public.confirm_arrival('cccccccc-0000-4000-b000-000000000001', 'cccccccc-0000-4000-a000-000000000002')->>'ok')::boolean = false, '非主揪不可手動確認');
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-a000-000000000002', true);
select pg_temp.assert_true((public.depart_trip('cccccccc-0000-4000-b000-000000000001')->>'ok')::boolean = false, '非主揪不可出發');
select pg_temp.assert_true((public.check_in_arrival('cccccccc-0000-4000-b000-000000000001', null, 121)->>'ok')::boolean = false, '拒絕 null 座標');
select pg_temp.assert_true((public.check_in_arrival('cccccccc-0000-4000-b000-000000000001', 'NaN', 121)->>'ok')::boolean = false, '拒絕 NaN 座標');
select pg_temp.assert_true((public.check_in_arrival('cccccccc-0000-4000-b000-000000000001', 91, 121)->>'ok')::boolean = false, '拒絕越界座標');
select pg_temp.assert_true(public.check_in_arrival('cccccccc-0000-4000-b000-000000000001', 24.987417 + degrees(150.1 / 6371000.0), 121.575920)->>'reason' like '距離上車點約 % 公尺，請走近一點或請主揪手動確認', '超過 150 公尺拒絕並顯示距離');
select pg_temp.assert_true((select arrived_at is null from public.trip_members where trip_id = 'cccccccc-0000-4000-b000-000000000001' and user_id = 'cccccccc-0000-4000-a000-000000000002'), '拒絕後到場紀錄不變');
select pg_temp.assert_true((public.check_in_arrival('cccccccc-0000-4000-b000-000000000001', 24.987417 + degrees(149.9 / 6371000.0), 121.575920)->>'ok')::boolean, '150 公尺內成功');
select pg_temp.assert_true((select arrived_at is not null and arrived_by = 'gps' from public.trip_members where trip_id = 'cccccccc-0000-4000-b000-000000000001' and user_id = 'cccccccc-0000-4000-a000-000000000002'), '寫入時間及 gps 方法');
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-a000-000000000001', true);
select pg_temp.assert_true((public.confirm_arrival('cccccccc-0000-4000-b000-000000000001', 'cccccccc-0000-4000-a000-000000000002')->>'ok')::boolean, '重複確認冪等');
select pg_temp.assert_true((select arrived_by = 'gps' from public.trip_members where trip_id = 'cccccccc-0000-4000-b000-000000000001' and user_id = 'cccccccc-0000-4000-a000-000000000002'), '不覆寫既有 gps 到場方式');
select pg_temp.assert_true((public.confirm_arrival('cccccccc-0000-4000-b000-000000000001', 'cccccccc-0000-4000-a000-000000000003')->>'ok')::boolean = false, '不可手動確認 pending 成員');
select pg_temp.assert_true((public.confirm_arrival('cccccccc-0000-4000-b000-000000000001', 'cccccccc-0000-4000-a000-000000000001')->>'ok')::boolean, '主揪可以手動確認自己');
select pg_temp.assert_true((select arrived_by = 'host' from public.trip_members where trip_id = 'cccccccc-0000-4000-b000-000000000001' and user_id = 'cccccccc-0000-4000-a000-000000000001'), '寫入 host 方式');
select pg_temp.assert_true((select count(*) = 2 from public.messages where trip_id = 'cccccccc-0000-4000-b000-000000000001'), '每次首次到場僅新增一筆系統訊息');
select pg_temp.assert_true((public.depart_trip('cccccccc-0000-4000-b000-000000000001')->>'ok')::boolean, '全員到場後可出發');
select pg_temp.assert_true((public.check_in_arrival('cccccccc-0000-4000-b000-000000000001', 24.987417, 121.575920)->>'ok')::boolean = false, '出發後不可打卡');
select pg_temp.assert_true((public.confirm_arrival('cccccccc-0000-4000-b000-000000000001', 'cccccccc-0000-4000-a000-000000000001')->>'ok')::boolean = false, '出發後不可手動確認');
select pg_temp.assert_true((public.complete_trip('cccccccc-0000-4000-b000-000000000001', array['cccccccc-0000-4000-a000-000000000001']::uuid[])->>'ok')::boolean = false, '保留主揪不可未到場的限制');
reset role;
update public.trips set status = 'recruiting' where id = 'cccccccc-0000-4000-b000-000000000001';
set local role authenticated;
select pg_temp.assert_true((public.check_in_arrival('cccccccc-0000-4000-b000-000000000001', 24.987417, 121.575920)->>'ok')::boolean = false, '招募中不可打卡');
select pg_temp.assert_true((public.confirm_arrival('cccccccc-0000-4000-b000-000000000001', 'cccccccc-0000-4000-a000-000000000001')->>'ok')::boolean = false, '招募中不可手動確認');
select set_config('request.jwt.claim.sub', '', true);
select pg_temp.assert_true((public.check_in_arrival('cccccccc-0000-4000-b000-000000000001', 24.987417, 121.575920)->>'ok')::boolean = false, '未登入不可打卡');
reset role;
select pg_temp.assert_true(not has_function_privilege('anon', 'public.check_in_arrival(uuid,double precision,double precision)', 'EXECUTE'), 'anon 無 RPC 執行權限');
rollback;
