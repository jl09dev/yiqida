-- 第 1 批：使用者資料表（profiles，對應 DFD 的 D1）、權限，以及只接受政大信箱的檢查。
-- 套用方式：Supabase 後台 SQL Editor 貼上執行，或用 `npx supabase db push`。

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  nickname text,
  gender text,
  terms_accepted_at timestamptz,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  -- 第二道防線：就算註冊前的 Hook 沒開，非政大信箱也建不出 profile（註冊會整個失敗）
  constraint profiles_email_nccu check (email ~* '^[^@[:space:]]+@nccu\.edu\.tw$'),
  constraint profiles_nickname_length check (nickname is null or char_length(nickname) between 1 and 12),
  constraint profiles_gender_value check (gender is null or gender in ('male', 'female'))
);

comment on table public.profiles is '使用者：學校信箱、暱稱、性別、同意條款時間、是否管理者';

alter table public.profiles enable row level security;

-- 第 1 批只需要讀自己的資料；第 2 批起再開放同團成員互看暱稱。
create policy "讀取自己的 profile" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

-- 不開放直接新增、修改、刪除：新增由下方 trigger 處理，初次設定走 complete_onboarding。
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- 帳號建立時自動新增 profile
-- ---------------------------------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, lower(new.email));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 初次設定：同意條款、暱稱、性別。只能做一次，同意時間用資料庫時間。
-- ---------------------------------------------------------------------------
create function public.complete_onboarding(p_nickname text, p_gender text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_nickname text := btrim(coalesce(p_nickname, ''));
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated';
  end if;
  if char_length(v_nickname) not between 1 and 12 then
    raise exception 'invalid_nickname';
  end if;
  if p_gender is null or p_gender not in ('male', 'female') then
    raise exception 'invalid_gender';
  end if;

  update public.profiles
     set nickname = v_nickname,
         gender = p_gender,
         terms_accepted_at = now()
   where id = (select auth.uid())
     and terms_accepted_at is null
  returning * into v_profile;

  if not found then
    raise exception 'already_onboarded';
  end if;
  return v_profile;
end;
$$;

revoke execute on function public.complete_onboarding(text, text) from public, anon;
grant execute on function public.complete_onboarding(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 註冊前檢查（Auth Hook：Before User Created）：只接受 @nccu.edu.tw
-- 套用後要到 Authentication → Hooks 啟用，選擇 public.hook_restrict_signup_to_nccu。
-- ---------------------------------------------------------------------------
create function public.hook_restrict_signup_to_nccu(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_email text := lower(coalesce(event -> 'user' ->> 'email', ''));
begin
  if v_email ~ '^[^@[:space:]]+@nccu\.edu\.tw$' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', '只接受政大信箱（@nccu.edu.tw）'
    )
  );
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_restrict_signup_to_nccu(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_restrict_signup_to_nccu(jsonb) from authenticated, anon, public;
