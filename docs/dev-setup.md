# 開發環境設定（給 B、C、D）

每位組員用**自己的免費 Supabase 專案**（dev 專案）開發測試，不需要設定 Gmail。
全部做完大約 20 分鐘。卡住時把「哪一步、畫面上的錯誤訊息」貼到 GitHub Issue 問 A，**不要貼金鑰或密碼**。

正式（production）專案只有 A 能存取，不要把正式專案的網址或金鑰放進自己的電腦。

---

## 1. 準備工具

- 安裝 [Node.js](https://nodejs.org/)（LTS 版）、[Git](https://git-scm.com/)、[VS Code](https://code.visualstudio.com/)。
- Windows 使用者：VS Code 終端機預設是 PowerShell，若輸入 `npm` 出現「已停用指令碼執行」，改打 **`npm.cmd`**（例如 `npm.cmd run dev`），或把終端機換成 Command Prompt。

## 2. 下載專案

```bash
git clone https://github.com/jl09dev/yiqida.git
cd yiqida
npm install
```

（之後每次開工前：`git checkout main && git pull`，再開自己的分支，見 `CONTRIBUTING.md` 第 3 節。）

## 3. 建立自己的 dev Supabase 專案

1. 到 <https://supabase.com/dashboard> 註冊或登入（用哪個信箱都可以）。
2. 按 **New project**：
   - 名稱：`yiqida-dev-<你的代號>`，例如 `yiqida-dev-b`
   - 資料庫密碼：自己設定並保存，**不要貼到任何地方**
   - 區域：Northeast Asia（Tokyo 或 Seoul）
3. 等專案建立完成（約 2 分鐘）。

> 免費專案**一週沒有使用會自動暫停**。左側選單變灰、點不進去時，到專案首頁按 **Restore project**，等幾分鐘即可，資料不會遺失。

## 4. 建立資料表與測試資料

在 dev 專案左側點 **SQL Editor → New query**，**依檔名順序**一份一份執行 `supabase/migrations/` 裡的每個檔案，最後執行 `supabase/seed.sql`：

1. VS Code 打開檔案 → `Ctrl+A` 全選 → `Ctrl+C` 複製
2. 貼到 SQL Editor → 按 **Run**（若跳出確認視窗按 **Run this query**）
3. 下方出現 `Success` 才做下一份；每份用一個新的 query

目前的順序：

| 順序 | 檔案 |
| --- | --- |
| 1 | `supabase/migrations/20261117000000_a_profiles.sql` |
| 2 | `supabase/migrations/20261129120000_a_schema.sql` |
| 3 | `supabase/migrations/20261129130000_a_allow_g_nccu.sql` |
| 4 | `supabase/migrations/20261130000000_b_trips.sql` |
| 5 | `supabase/migrations/20261130130000_c_status.sql` |
| 6 | `supabase/migrations/20261130200000_a_reports_hide_decision.sql` |
| 7 | `supabase/migrations/20261130210000_d_reviews.sql` |
| 8 | `supabase/migrations/20261201000000_c_exclude_host_no_show.sql` |
| 9 | `supabase/migrations/20261201090000_d_no_show_rating.sql` |
| 10 | `supabase/migrations/20261202010000_a_round2_members_arrival.sql` |
| 11 | `supabase/migrations/20261202010100_a_round2_route_points.sql` |
| 12 | `supabase/migrations/20261202010200_a_round2_rating_summaries.sql` |
| 最後 | `supabase/seed.sql`（測試資料） |

完成後到左側 **Table Editor**，應該看到 `profiles`、`trips`、`trip_members`、`messages`、`ratings`、`credit_events`、`reports`、`pickup_locations`、`trip_route_points` 九張表，而且有資料。

**之後別人的 migration 合併進 `main` 時**：`git pull` 後，把新出現的 migration 檔依檔名順序執行即可（舊的不用重跑）。想把測試資料還原，就再執行一次 `seed.sql`。

## 5. 啟用「只收政大信箱」的 Hook

1. 左側 **Authentication → Hooks**（或 Auth Hooks）→ **Add hook** → **Before User Created hook**
2. 開關打開、**Hook type** 選 **Postgres**、**Schema** 選 **public**、**Function** 選 **`hook_restrict_signup_to_nccu`**
3. 按 **Create hook**，卡片顯示 **ENABLED** 即完成

## 6. 設定 `.env.local`

1. 在專案根目錄複製 `.env.example`，改名為 **`.env.local`**（這個檔案不會被提交到 Git）。
2. 填入自己 dev 專案的值：

```
NEXT_PUBLIC_SUPABASE_URL=https://你的專案代碼.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
NEXT_PUBLIC_DEV_LOGIN=true
```

- **URL**：專案首頁的 Project URL，或 **Project Settings → Data API**。只要到 `.supabase.co`，**後面不要有 `/rest/v1/`**。
- **Publishable key**：**Project Settings → API Keys** 的 `sb_publishable_` 開頭那把（若只有 legacy 版本，用 `anon` key 也可以）。**不要**用 `secret` / `service_role` key。
- **`NEXT_PUBLIC_DEV_LOGIN=true`**：登入頁會多出「開發測試登入」，只在自己電腦上開。

## 7. 啟動並用測試帳號登入

```bash
npm run dev
```

打開 <http://localhost:3000>（改了 `.env.local` 後要按 `Ctrl+C` 停掉再重新執行）。

在登入頁**下方虛線框「開發測試登入」**，用 `seed.sql` 建立的測試帳號登入，密碼一律 **`yiqida-dev-1234`**：

| 帳號 | 暱稱 | 性別 | 適合測試 |
| --- | --- | --- | --- |
| `test-a1@nccu.edu.tw` | 小安 | 女 | 管理者；「自十 → 松山機場」的主揪（已停止招募）；有一趟待互評 |
| `test-b1@nccu.edu.tw` | 阿哲 | 男 | 「正門 → 公館」限同性別團的主揪 |
| `test-c1@nccu.edu.tw` | 若晴 | 女 | 「自十 → 臺北車站」的主揪；被標記過未到場 |
| `test-d1@nccu.edu.tw` | 柏宇 | 男 | 一般成員；有一團已取消 |
| `test-e1@nccu.edu.tw` | 品妤 | 女 | 「山居 → 信義」已滿團的主揪 |
| `test-f1@g.nccu.edu.tw` | 子翔 | 男 | `@g.nccu.edu.tw` 信箱；退出過一團 |

要測兩個人互動（例如搶最後一席、主揪與成員聊天）：開一個一般視窗和一個**無痕視窗**，各登入一個帳號。

各團的時間、狀態與成員寫在 `supabase/seed.sql` 最上方的說明。

### 測試週的登入方式與寄信限制

測試週一律使用上方的「開發測試登入」，避免反覆寄信消耗額度。Allison 已在實測專案接好 Gmail SMTP 並調整 Rate Limits，本次不需再更動設定；其他組員自己的 dev 專案仍須各自設定 SMTP 才能實測驗證碼。

需要測驗證碼時，同一信箱兩次寄送至少間隔 **60 秒**，請等按鈕倒數結束再試。每小時寄信仍有專案的寄信上限，另外也受 Gmail SMTP 寄信額度限制；不要用連按或換信箱的方式重試，實際上限由 Allison 在專案設定確認，不在文件寫死。收到限流提示時先等候或改用開發測試登入。請固定使用同一個政大信箱登入，`@nccu.edu.tw` 與 `@g.nccu.edu.tw` 會被視為不同帳號。

## 8. 常見問題

| 狀況 | 原因與解法 |
| --- | --- |
| `npm` 出現「已停用指令碼執行」 | 改打 `npm.cmd`，見第 1 步 |
| 啟動時說 port 已被使用、或 `Another Next.js dev server is running` | 已經有一個在跑；用訊息裡的網址，或關掉舊的終端機再啟動 |
| 登入頁顯示「尚未設定 Supabase 金鑰」 | `.env.local` 沒存檔、變數名稱打錯，或改完沒重新啟動 |
| 「信箱或密碼錯誤」 | 還沒執行 `seed.sql`，或 `NEXT_PUBLIC_SUPABASE_URL` 連到別的專案 |
| 登入頁沒有「開發測試登入」 | `.env.local` 少了 `NEXT_PUBLIC_DEV_LOGIN=true`，或改完沒重新啟動 |
| 執行 `seed.sql` 時跳出「This query creates tables without enabling Row Level Security」 | seed 用了執行完就刪除的暫存表，按 **Run without RLS** 即可。執行 migration 時出現這個警告則先按 **Cancel**，開 Issue 問 A |
| SQL 出現 `already exists` | 這份之前已執行過，跳過即可 |
| SQL 出現 `relation ... does not exist` | 順序錯了，先執行前面的 migration |
| Supabase 選單全部變灰 | 專案被暫停，到首頁按 **Restore project** |

## 第二輪地基與介面契約

- `pickup_locations(id, latitude, longitude)`：登入者可讀、不可寫。地圖與 C 的到場 RPC 從表中讀取，勿把座標寫死。日後由 A 新增 migration 更新初始座標。
- `trip_members.arrived_at / arrived_by`：兩欄同時為 null 或同時有值；來源僅 `gps`、`host`。前端不可直接 UPDATE，C 的 RPC 應驗證停招、已加入、本人定位或主揪權限；GPS 半徑為 **80 公尺**，不保存原始到場座標。
- `trip_route_points(id, trip_id, latitude, longitude, recorded_at)`：只有 joined/completed/no_show 成員與管理者可讀，已開 Realtime；前端不可直接新增。D 的 RPC 應鎖定行程並驗證呼叫者為主揪、狀態為 departed 與分享同意，時間使用資料庫時間。主揪每 15 秒更新；鎖定或背景時無法定位，路線可能有斷點。
- `get_rating_summaries(user_ids uuid[])`：僅登入者可呼叫；回傳 user_id、avg_score（小數一位，無評分為 null）、rating_count（無評分為 0）。空陣列回傳空集合、重複 ID 去重、不存在的 ID 不回傳；不提供單筆評分與評分者。前端使用 `getRatingSummaries()` 的 `{ ok, summaries }` 結果。
- 到場欄位在共用型別中暫為 optional，維持第一輪資料來源相容；C 更新資料讀取後應明確提供 null 或時間。
- B/C/D 的新 RPC 尚未包含在地基內：join_trip 仍直接加入，depart_trip 仍沿用第一輪檢查。第二輪種子 T8 的 pending/rejected 僅供資料庫驗收；B/D 目前使用非 left 查詢，會誤算這些測試成員，待各自第二輪修正。

### 路線保存與手動清除

A 每日於 Supabase SQL Editor 執行下列清除（本次不設定正式環境或排程）。現有 trips 沒有完成時間，不能用預計出發時間代替；以 C 的 complete_trip 寫入的「行程已完成，記得互評喔」系統訊息時間判斷。缺少完成訊息時保留並由 A 查明，不提前刪除。D/C 若更改完成訊息契約，須同步調整清除方式。

```sql
delete from public.trip_route_points rp
using public.trips t
where rp.trip_id = t.id and t.status = 'completed'
  and (select max(m.created_at) from public.messages m
       where m.trip_id = t.id and m.sender_id is null
         and m.content = '行程已完成，記得互評喔') <= now() - interval '90 days';
```

### 第二輪驗收

先依檔名順序套用全部 migration，再執行 seed（僅 dev）。

1. T8：若晴與品妤能看自己的 pending/rejected 狀態，但不能讀取或新增該團訊息；若晴不是管理者，is_trip_member 應為 false。
2. T9：小安已到場、阿哲未到場；登入者直接修改 arrived_at/arrived_by 應被拒絕。出發阻擋待 C 更新 depart_trip 後驗收。
3. T10：小安與子翔可讀路線，管理者可讀；無關成員不可讀、任何登入者直接新增應被拒絕。訂閱 Realtime 後由 SQL Editor 新增點，只有有權限者收到。
4. 上車點：登入者可讀三點，未登入不可讀；登入者不可新增、修改、刪除。
5. 評分摘要：小安平均 5.0／1 次、子翔 4.0／1 次、未被評者 null／0；匿名不可呼叫。一般人仍看不到他人給出的單筆評分。
6. T1–T7 回歸：開團、加團（含搶最後一席）、聊天、停招、出發、退出、完成、互評與管理回報。以 375px 寬度確認畫面並附 PR 截圖。

## 第三輪：即時更新與 App 內提示

由 Allison 在 Supabase 套用 `20261202120000_a_realtime_trips_members.sql`；此 PR **不直接執行**。只把 `public.trips`、`public.trip_members` 加入 `supabase_realtime`，不更動任何 RLS 或授權；已在 publication 中的表會跳過。

套用後查詢：

```sql
select schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime' order by schemaname, tablename;
```

結果應包含 `public.trips`、`public.trip_members`，以及原有 `public.messages`、`public.trip_route_points`。

B 的明細頁與 C 的聊天室可使用相同模式；在各自資料層訂閱，事件觸發後重新讀取，離開頁面時取消：

```ts
const channel = db.channel(`trip-details:${tripId}`)
  .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trips", filter: `id=eq.${tripId}` }, reload)
  .on("postgres_changes", { event: "INSERT", schema: "public", table: "trip_members", filter: `trip_id=eq.${tripId}` }, reload)
  .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trip_members", filter: `trip_id=eq.${tripId}` }, reload)
  .subscribe();
// cleanup: void db.removeChannel(channel);
```

INSERT/UPDATE 仍依目前登入者的 SELECT 權限與 RLS 過濾，filter 只是減少事件，不能取代授權。不要訂閱 DELETE 作為通知來源；它無法使用相同的逐列 RLS 過濾。未開 replica identity full，UPDATE 的 old 不保證含 status，應重新讀取或與本機先前狀態比較。[Supabase 官方說明](https://supabase.com/docs/guides/realtime/postgres-changes)

A 的 layout 已負責全域提示，B/C 應避免重複提示。同一團正在聊天室時不累積未讀；未讀分為 chat（訊息、行程狀態）與 trip（新申請、申請結果）。進入明細只清除 trip，不會清掉聊天未讀；進入聊天室清除該團兩類未讀。新申請與同意／拒絕提示連到明細，新訊息與行程狀態提示連到聊天室。舊版已保存的總數保留為 chat。未讀數與去重事件 ID 依帳號存在本機 localStorage（上限 500 個事件 ID），不存訊息內容。儲存遭封鎖時退回記憶體。只涵蓋 App 開著且訂閱連線正常時收到的新事件，離線期間不保證補通知；不是手機背景推播。

### 套用後兩個瀏覽器驗收

一般＋無痕視窗，各用不同測試帳號登入，viewport 約 375px；不用 OTP 寄信。

1. 主揪停在首頁，另一帳號申請加入：主揪 3 秒內看見「我的行程」紅色未讀徽章與新申請提示；重複送出同一個 pending 不重複計數。被拒絕後重新申請（UPDATE）也須通知。
2. 已加入的兩位成員，一人停在首頁，另一人在聊天室傳訊息：3 秒內顯示上方可點擊提示與未讀數；點提示進入正確聊天室，該團未讀歸零。
3. 留在該團聊天室時收到訊息不累加；自己的訊息與系統訊息不計未讀。
4. 主揪停止招募／出發／完成時，另一位成員 3 秒內收到狀態通知；非狀態欄位變動不增加未讀。
5. 重新整理仍保留未讀；切換帳號不混用。退出／被拒絕或無關的團不收到新訊息通知；無關招募團的狀態不計數。
6. 儲存不可用時頁面不崩潰；關閉／離開 App、登出或切換帳號時取消舊訂閱，不重複累加。

本 PR 的真實 Realtime 驗收須等 migration 套用後完成；靜態檢查或模擬事件測試不等於兩帳號實測通過。

寄送倒數只在寄送成功或收到 429／「操作太頻繁」時開始；信箱格式、網路或其他寄送錯誤不啟動倒數，可修正後立即重試。申請者 pending → joined／rejected 時會收到申請結果提示，計入 trip 類未讀；在該團明細頁已閱讀時不累計。
