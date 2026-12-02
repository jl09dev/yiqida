-- =============================================================================
-- 測試資料（只能在自己的 dev 專案執行，絕對不要在正式專案執行）
--
-- 套用方式：先依檔名順序執行 supabase/migrations/ 的所有檔案，再在 SQL Editor 執行本檔。
-- 可以重複執行：每次都會先刪掉上一次的測試資料，再重新建立（時間會以「現在」重新計算）。
--
-- 測試帳號（登入頁下方「開發測試登入」，需在 .env.local 設定 NEXT_PUBLIC_DEV_LOGIN=true）：
--   密碼一律：yiqida-dev-1234
--   test-a1@nccu.edu.tw    小安  女  管理者
--   test-b1@nccu.edu.tw    阿哲  男
--   test-c1@nccu.edu.tw    若晴  女
--   test-d1@nccu.edu.tw    柏宇  男
--   test-e1@nccu.edu.tw    品妤  女
--   test-f1@g.nccu.edu.tw  子翔  男
--
-- 行程（時間都相對於執行當下）：
--   T1 招募中：自十 → 臺北車站，明天 08:30，若晴主揪，柏宇已加入（子翔加入後退出）
--   T2 招募中、限同性別：正門 → 公館，3 小時後，阿哲主揪，子翔已加入
--   T3 招募中但已滿：山居 → 信義，後天 18:00，品妤主揪，3/3 人
--   T4 已停止招募：自十 → 松山機場，明天 17:20，小安主揪，阿哲、品妤已加入，有聊天訊息
--   T5 已完成、待互評：正門 → 公館，昨天，阿哲主揪，小安完成、若晴未到場
--   T6 已完成、已互評：山居 → 信義，6 天前，品妤主揪，小安、子翔完成，有一筆待處理回報
--   T7 已取消：正門 → 西門，明天，柏宇主揪
--   T8 第二輪申請：正門 → 公館，小安主揪，若晴 pending、品妤 rejected
--   T9 第二輪等待到場：自十 → 公館，小安已到、阿哲未到
--   T10 第二輪行程中：山居 → 信義，小安與子翔均到場，有路線點
-- 注意：B 改版前的 UI 會把非 left 成員算進人數，T8 僅供資料庫權限驗收。
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 0. 清除上一次的測試資料
-- ---------------------------------------------------------------------------
create temporary table seed_users (id uuid primary key, email text, nickname text, gender text, is_admin boolean) on commit drop;
insert into seed_users values
  ('00000000-0000-4000-a000-000000000001', 'test-a1@nccu.edu.tw',   '小安', 'female', true),
  ('00000000-0000-4000-a000-000000000002', 'test-b1@nccu.edu.tw',   '阿哲', 'male',   false),
  ('00000000-0000-4000-a000-000000000003', 'test-c1@nccu.edu.tw',   '若晴', 'female', false),
  ('00000000-0000-4000-a000-000000000004', 'test-d1@nccu.edu.tw',   '柏宇', 'male',   false),
  ('00000000-0000-4000-a000-000000000005', 'test-e1@nccu.edu.tw',   '品妤', 'female', false),
  ('00000000-0000-4000-a000-000000000006', 'test-f1@g.nccu.edu.tw', '子翔', 'male',   false);

-- 要清掉的帳號：這次的固定 id，加上信箱相同的舊帳號（例如之前在後台手動建立的 test-a1）
create temporary table seed_old on commit drop as
  select u.id from auth.users u
   where u.id in (select id from seed_users) or lower(u.email) in (select email from seed_users);

delete from public.reports
 where reporter_id in (select id from seed_old) or reported_id in (select id from seed_old) or resolved_by in (select id from seed_old);
delete from public.ratings where rater_id in (select id from seed_old) or ratee_id in (select id from seed_old);
delete from public.credit_events where user_id in (select id from seed_old);
delete from public.messages where sender_id in (select id from seed_old);
delete from public.trips where host_id in (select id from seed_old);   -- 連帶刪除成員、訊息、評分、回報
delete from public.trip_members where user_id in (select id from seed_old);
delete from auth.identities where user_id in (select id from seed_old);
delete from auth.users where id in (select id from seed_old);          -- 連帶刪除 profiles

-- ---------------------------------------------------------------------------
-- 1. 測試帳號（密碼 yiqida-dev-1234，信箱已確認）。profiles 由 trigger 自動建立
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('yiqida-dev-1234', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
  '', '', '', '', '', '', '', ''
from seed_users u;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       now(), now(), now()
from seed_users u;

update public.profiles p
   set nickname = u.nickname, gender = u.gender, is_admin = u.is_admin, terms_accepted_at = now() - interval '20 days'
  from seed_users u
 where p.id = u.id;

-- ---------------------------------------------------------------------------
-- 2. 行程
-- ---------------------------------------------------------------------------
-- 台北時間的「今天 0 點」，方便寫「明天 08:30」這類時間
create temporary table seed_t (today timestamptz) on commit drop;
insert into seed_t select date_trunc('day', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei';

insert into public.trips (id, host_id, pickup, destination, dest_lat, dest_lng, depart_at, max_members, gender_pref, note, status, created_at)
select v.id::uuid, v.host::uuid, v.pickup, v.dest, v.lat, v.lng, v.depart, v.maxm, v.pref, v.note, v.status, v.depart - interval '1 day'
from seed_t t, lateral (values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000003', 'zq10',      '臺北車站', 25.0478, 121.5170, t.today + interval '1 day 8 hours 30 minutes', 4::smallint, 'any',  '要趕 9:10 的高鐵，會準時出發喔！', 'recruiting'),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-000000000002', 'main_gate', '公館',     25.0147, 121.5343, date_trunc('hour', now()) + interval '3 hours', 4::smallint, 'same', '',                               'recruiting'),
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-a000-000000000005', 'shanju',    '信義',     25.0339, 121.5645, t.today + interval '2 days 18 hours',        3::smallint, 'any',  '去信義看展～',                    'recruiting'),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-a000-000000000001', 'zq10',      '松山機場', 25.0634, 121.5519, t.today + interval '1 day 17 hours 20 minutes', 4::smallint, 'any', '有一個 24 吋行李箱',              'closed'),
  ('00000000-0000-4000-b000-000000000005', '00000000-0000-4000-a000-000000000002', 'main_gate', '公館',     25.0147, 121.5343, t.today - interval '1 day' + interval '19 hours 30 minutes', 3::smallint, 'any', '',            'completed'),
  ('00000000-0000-4000-b000-000000000006', '00000000-0000-4000-a000-000000000005', 'shanju',    '信義',     25.0339, 121.5645, t.today - interval '6 days' + interval '12 hours', 4::smallint, 'any', '',                      'completed'),
  ('00000000-0000-4000-b000-000000000007', '00000000-0000-4000-a000-000000000004', 'main_gate', '西門',     25.0421, 121.5081, t.today + interval '1 day 13 hours',         3::smallint, 'any',  '',                               'cancelled')
) as v(id, host, pickup, dest, lat, lng, depart, maxm, pref, note, status);

-- 尚未出發的團建立時間改為現在（建立時間不能晚於現在）
update public.trips set created_at = least(created_at, now())
 where id::text like '00000000-0000-4000-b000-%';

-- ---------------------------------------------------------------------------
-- 3. 成員
-- ---------------------------------------------------------------------------
insert into public.trip_members (trip_id, user_id, role, status, left_at)
select v.trip::uuid, v.usr::uuid, v.role, v.status, case when v.status = 'left' then now() - interval '1 hour' end
from (values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000003', 'host',   'joined'),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000004', 'member', 'joined'),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000006', 'member', 'left'),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-000000000002', 'host',   'joined'),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-000000000006', 'member', 'joined'),
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-a000-000000000005', 'host',   'joined'),
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-a000-000000000003', 'member', 'joined'),
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-a000-000000000004', 'member', 'joined'),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-a000-000000000001', 'host',   'joined'),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-a000-000000000002', 'member', 'joined'),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-a000-000000000005', 'member', 'joined'),
  ('00000000-0000-4000-b000-000000000005', '00000000-0000-4000-a000-000000000002', 'host',   'completed'),
  ('00000000-0000-4000-b000-000000000005', '00000000-0000-4000-a000-000000000001', 'member', 'completed'),
  ('00000000-0000-4000-b000-000000000005', '00000000-0000-4000-a000-000000000003', 'member', 'no_show'),
  ('00000000-0000-4000-b000-000000000006', '00000000-0000-4000-a000-000000000005', 'host',   'completed'),
  ('00000000-0000-4000-b000-000000000006', '00000000-0000-4000-a000-000000000001', 'member', 'completed'),
  ('00000000-0000-4000-b000-000000000006', '00000000-0000-4000-a000-000000000006', 'member', 'completed'),
  ('00000000-0000-4000-b000-000000000007', '00000000-0000-4000-a000-000000000004', 'host',   'joined')
) as v(trip, usr, role, status);

-- ---------------------------------------------------------------------------
-- 4. 聊天訊息（sender 為 null＝系統訊息）
-- ---------------------------------------------------------------------------
insert into public.messages (trip_id, sender_id, content, created_at)
select v.trip::uuid, v.sender::uuid, v.content, now() - v.ago
from (values
  ('00000000-0000-4000-b000-000000000001', null,                                    '行程已建立',                      interval '5 hours'),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000003', '大家好～明天 8:25 在自十門口集合！', interval '4 hours 50 minutes'),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000004', '收到',                              interval '4 hours'),
  ('00000000-0000-4000-b000-000000000004', null,                                    '行程已建立',                      interval '20 hours'),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-a000-000000000002', '請問會走市民大道嗎？',              interval '18 hours'),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-a000-000000000005', '我可能會晚 2 分鐘，先說聲抱歉',      interval '6 hours'),
  ('00000000-0000-4000-b000-000000000004', null,                                    '主揪已停止招募',                  interval '2 hours'),
  ('00000000-0000-4000-b000-000000000005', '00000000-0000-4000-a000-000000000002', '我叫好車了，車牌 ABC-1234',         interval '1 day'),
  ('00000000-0000-4000-b000-000000000005', null,                                    '行程已完成，記得互評喔',          interval '20 hours'),
  ('00000000-0000-4000-b000-000000000006', null,                                    '行程已完成，記得互評喔',          interval '6 days')
) as v(trip, sender, content, ago);

-- ---------------------------------------------------------------------------
-- 5. 互評、信用紀錄、回報
-- ---------------------------------------------------------------------------
-- T6：小安已評完（T5 留給小安測試互評）
insert into public.ratings (trip_id, rater_id, ratee_id, score, reason) values
  ('00000000-0000-4000-b000-000000000006', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000005', 5, null),
  ('00000000-0000-4000-b000-000000000006', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000006', 4, null),
  ('00000000-0000-4000-b000-000000000006', '00000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001', 5, null);

insert into public.credit_events (user_id, trip_id, type) values
  ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000005', 'no_show');

insert into public.reports (trip_id, reporter_id, reported_id, category, description, status, decision, resolved_by, resolved_at, created_at) values
  ('00000000-0000-4000-b000-000000000005', '00000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000003',
   '未到場', '等了 10 分鐘都沒出現，訊息也沒回。', 'pending', null, null, null, now() - interval '19 hours'),
  ('00000000-0000-4000-b000-000000000006', '00000000-0000-4000-a000-000000000006', null,
   '費用糾紛', '下車後對分攤金額有誤會，後來有講開。', 'resolved', '已聯繫雙方確認，屬誤會，不另處理。',
   '00000000-0000-4000-a000-000000000001', now() - interval '5 days', now() - interval '6 days');

-- 第二輪專用案例；保留 T1–T7 的第一輪驗收資料。
insert into public.trips (id, host_id, pickup, destination, dest_lat, dest_lng, depart_at, max_members, status)
values
  ('00000000-0000-4000-b000-000000000008', '00000000-0000-4000-a000-000000000001', 'main_gate', '公館', 25.0147, 121.5343, now() + interval '2 hours', 4, 'recruiting'),
  ('00000000-0000-4000-b000-000000000009', '00000000-0000-4000-a000-000000000001', 'zq10', '公館', 25.0147, 121.5343, now() + interval '1 hour', 4, 'closed'),
  ('00000000-0000-4000-b000-000000000010', '00000000-0000-4000-a000-000000000001', 'shanju', '信義', 25.0339, 121.5645, now() - interval '5 minutes', 4, 'departed');

insert into public.trip_members (trip_id, user_id, role, status)
select ('00000000-0000-4000-b000-' || lpad(v.trip::text, 12, '0'))::uuid,
       ('00000000-0000-4000-a000-' || lpad(v.usr::text, 12, '0'))::uuid, v.role, v.status
from (values
  (8, 1, 'host', 'joined'), (8, 3, 'member', 'pending'), (8, 5, 'member', 'rejected'),
  (9, 1, 'host', 'joined'), (9, 2, 'member', 'joined'),
  (10, 1, 'host', 'joined'), (10, 6, 'member', 'joined')
) as v(trip, usr, role, status);

update public.trip_members set arrived_at = now() - interval '6 minutes', arrived_by = 'host'
where (trip_id = '00000000-0000-4000-b000-000000000009' and role = 'host')
   or trip_id = '00000000-0000-4000-b000-000000000010';

insert into public.messages (trip_id, content) values
  ('00000000-0000-4000-b000-000000000008', '申請者不可讀取這則團內訊息');
insert into public.trip_route_points (trip_id, latitude, longitude, recorded_at) values
  ('00000000-0000-4000-b000-000000000010', 24.979538, 121.570857, now() - interval '45 seconds'),
  ('00000000-0000-4000-b000-000000000010', 24.980000, 121.571000, now() - interval '30 seconds'),
  ('00000000-0000-4000-b000-000000000010', 24.980500, 121.571300, now() - interval '15 seconds');

commit;
