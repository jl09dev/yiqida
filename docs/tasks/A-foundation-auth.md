# 任務 A：地基、登入、部署、整合

負責人：A（Allison）。先讀 `CONTRIBUTING.md` 與 `docs/spec.md`。

**第 0 階段（地基）必須最先完成並合併**，B、C、D 才能開始。地基越早合併，大家越早開工；能用的先合，細節之後再補。

---

## 第 0 階段：地基（分支 `A/foundation`）

### 1. Supabase 連線
- 安裝 Supabase 官方套件，建立 `src/lib/supabase/` 內的瀏覽器端與伺服器端連線工具（依目前 Next.js 16 與 Supabase 官方文件的做法）。
- `.env.example` 列出需要的變數名稱（`NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`；Supabase 已把 anon key 改名為 publishable key），不寫值。

### 2. 資料表與權限（`supabase/migrations/<時間>_a_schema.sql`）
- 依規格「資料表設計」建立 7 張表：`profiles`、`trips`、`trip_members`、`messages`、`ratings`、`credit_events`、`reports`。
- `trips` 的目的地要同時有文字與地圖座標（緯度、經度）。
- 狀態欄位只接受規格「行程與成員狀態機」列出的值（`recruiting`、`closed`、`departed`、`completed`、`cancelled`；`joined`、`left`、`completed`、`no_show`）。
- 約束條件：人數上限 2–4、評分 1–5、同一人同一行程只能一筆成員紀錄、同一行程每人對每人只能評一次。
- 每張表都開 RLS，依規格設定誰能讀、誰能寫：
  - 聊天訊息只有該團「已加入」的成員能讀與新增；
  - 回報只有回報者本人與管理者能讀；
  - 行程、成員、評分等**修改動作只能透過資料庫函式**，不開放前端直接改寫。
- 新使用者登入時自動建立 `profiles` 列；`profiles.email` 必須是 `@nccu.edu.tw` 或 `@g.nccu.edu.tw`（資料庫層也要檢查）。
- 為 `messages` 開啟 Realtime。

### 3. 共用型別與資料存取層
- `src/lib/data/types.ts`：把 `src/mock/data.ts` 的型別與常數（狀態、上車點、評分原因、回報類別、人數上限、提前天數）搬過來，作為唯一來源。
- 建立以下模組，**函式名稱與參數先定好**，內容暫時呼叫現有假資料（`src/lib/store.ts`），讓頁面先改成從這裡匯入：

| 檔案 | 擁有者 | 函式（全部 async，回傳 `{ ok: true, ... }` 或 `{ ok: false, reason }`） |
| --- | --- | --- |
| `src/lib/data/auth.ts` | A | `sendOtp(email)`、`verifyOtp(email, code)`、`signOut()`、`getMyProfile()`、`completeOnboarding(nickname, gender)` |
| `src/lib/data/trips.ts` | B | `listOpenTrips(filters)`、`getTrip(id)`、`getTripMembers(id)`、`createTrip(input)`、`joinTrip(id)` |
| `src/lib/data/chat.ts` | C | `listMessages(tripId)`、`sendMessage(tripId, content)`、`subscribeMessages(tripId, onMessage)`、`closeRecruiting(tripId)`、`departTrip(tripId)`、`completeTrip(tripId, noShowIds)`、`cancelTrip(tripId)`、`leaveTrip(tripId)` |
| `src/lib/data/reviews.ts` | D | `listMyTrips()`、`pendingReviewTrips()`、`reviewTargets(tripId)`、`submitRating(...)`、`submitReport(...)` |
| `src/lib/data/admin.ts` | D | `listReports()`、`resolveReport(reportId, decision)`、`basicStats()` |

- 把所有頁面改成從 `src/lib/data/` 匯入，不再直接匯入 `src/lib/store.ts`。畫面行為維持和 demo 一樣。
- 這一步完成後，B、C、D 只需要改自己模組的內容與自己的頁面。

### 4. 測試資料與開發說明
- `supabase/seed.sql`：幾位假使用者、各種狀態的行程（招募中、已停止招募、已完成待互評）、幾則訊息與一筆回報，讓 B、C、D 不用等彼此也能測試。
- `docs/dev-setup.md`：寫給組員的步驟——怎麼開自己的免費 Supabase dev 專案、套用 migration 與 seed、填 `.env.local`、在 dev 專案登入測試（查最新 Supabase 文件，選一個不需要設定 Gmail 的方法）。

### 5. 地基完成的檢查
- 套用 migration 與 seed 後，`npm run build` 成功，demo 的所有頁面仍能點完。
- 合併後，在群組通知 B、C、D 開工。

---

## 第 1 階段：登入與初次設定（分支 `A/auth`，與 B、C、D 同時進行）

- `auth.ts` 改成真的 Supabase Email OTP：寄 **6 位數驗證碼**（不是連結），只收 `@nccu.edu.tw` 與 `@g.nccu.edu.tw`（前端與後端都檢查）。
- 正式專案設定專用 Gmail 的 SMTP（應用程式密碼由 Allison 自己輸入）。
- 初次設定頁：同意條款與隱私權政策（連到 D 做的 `/terms`、`/privacy`）、暱稱、性別（只有男、女）。
- 未登入時進入 App 頁面要導回登入頁；未完成初次設定要導到設定頁。
- 登出功能。

**驗收**：用政大信箱收到驗證碼並登入；非政大信箱被拒絕；新使用者一定會經過初次設定。

---

## 第 2 階段：部署與整合

- Vercel 匯入 `jl09dev/yiqida`，設定環境變數，確認每個 PR 都有預覽網址。
- 依 `CONTRIBUTING.md` 第 10 節審核與合併 B、C、D 的 PR。
- 全部合併後：移除 `src/lib/store.ts`、`src/mock/` 與 Demo 標示，跑一次完整流程（登入 → 開團 → 加團 → 聊天 → 停止招募 → 出發 → 完成 → 互評 → 管理者處理回報）。
- 實測政大信箱是否把驗證信擋進垃圾郵件。
