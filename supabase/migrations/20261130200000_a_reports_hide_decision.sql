-- 回報的處理決定不回傳給回報學生（規格：處理決定留存供管理者與週報使用）。
--
-- 原本 reports 開放整張表 select，回報者能透過 API 讀到 decision。
-- 改成欄位層級權限：前端只能讀不含處理內容的欄位；管理者透過 admin_list_reports() 讀完整資料。
--
-- 注意（給 D）：
-- - 前端查 reports 時要列出欄位，不能用 select('*')，否則會因為沒有 decision 欄位權限而失敗。
-- - 回報者可以看到 status（pending／resolved），用來顯示「待處理／已處理」，但看不到決定內容。

revoke select on public.reports from authenticated;

grant select (id, trip_id, reporter_id, reported_id, category, description, status, created_at)
  on public.reports to authenticated;

-- 管理者讀取所有回報（含處理決定），新的在前
create function public.admin_list_reports()
returns setof public.reports
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception '只有管理者可以查看回報處理資料' using errcode = '42501';
  end if;
  return query
    select r.* from public.reports r
     order by r.created_at desc;
end;
$$;

revoke execute on function public.admin_list_reports() from public, anon;
grant execute on function public.admin_list_reports() to authenticated;
