-- 開放政大學生 Google 帳號網域 @g.nccu.edu.tw（規格變更，2026-11-29）。
-- 接受：@nccu.edu.tw 與 @g.nccu.edu.tw；其他子網域（例如 xxx.nccu.edu.tw）仍拒絕。

-- 資料表層的信箱限制
alter table public.profiles drop constraint profiles_email_nccu;
alter table public.profiles add constraint profiles_email_nccu
  check (email ~* '^[^@[:space:]]+@(g\.)?nccu\.edu\.tw$');

-- 註冊前檢查（Auth Hook：Before User Created）。函式名稱不變，Hooks 設定不用重新選
create or replace function public.hook_restrict_signup_to_nccu(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_email text := lower(coalesce(event -> 'user' ->> 'email', ''));
begin
  if v_email ~ '^[^@[:space:]]+@(g\.)?nccu\.edu\.tw$' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', '只接受政大信箱（@nccu.edu.tw 或 @g.nccu.edu.tw）'
    )
  );
end;
$$;
