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
| 最後 | `supabase/seed.sql`（測試資料） |

完成後到左側 **Table Editor**，應該看到 `profiles`、`trips`、`trip_members`、`messages`、`ratings`、`credit_events`、`reports` 七張表，而且有資料。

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

> 驗證碼登入（上方的「寄送驗證碼」）在 dev 專案只能寄給自己 Supabase 帳號的信箱，而且寄出的是連結不是驗證碼——要改成驗證碼必須設定自訂 SMTP。**開發時一律用測試帳號登入**，驗證碼登入由 A 在正式專案驗收。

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
