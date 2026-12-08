# 一起搭 — 團隊開發規則

這份規則給**四位組員**與**每個人使用的 AI 開發工具**（Claude Code、Codex、Copilot、Cursor 等）共同遵守。
AI 在寫任何程式之前，必須完整讀過本文件、`docs/spec.md`，以及自己負責的任務檔 `docs/tasks/<代號>-*.md`。

---

## 0. 給 AI 的開工流程（每次開始工作都要做）

1. 讀 `CONTRIBUTING.md`（本文件）、`docs/spec.md`、自己的任務檔 `docs/tasks/<代號>-*.md`。
2. 問使用者「你是哪一位組員（A／B／C／D）？」，確認後只做該任務檔列出的工作。
3. 執行 `git checkout main && git pull`，再從最新的 `main` 開新分支（命名見第 3 節）。
4. 先列出這次要做的事、會新增或修改哪些檔案，**等使用者確認後才動手**。
5. 規格沒寫到、規格互相矛盾、或需要改到別人負責的檔案時：**停下來告訴使用者**，請他到 GitHub 開 Issue 問整合者，不要自己猜。
6. 完成後依第 7 節自我檢查，推上分支並開 Pull Request（PR），不要合併。

---

## 1. 分工

| 代號 | 負責範圍 | 組員 | GitHub 帳號 |
| --- | --- | --- | --- |
| A | 地基、登入與初次設定、部署、**整合與合併** | Allison（劉芊禕） | jl09dev |
| B | 找團與開團：首頁地圖／列表、開團、行程明細、加團 | 廖佩忻 | liaopeixin0826 |
| C | 團內聊天與行程狀態：聊天室、停止招募、出發、完成、取消、退出 | 黃允樂 | YunLeHuang-111 |
| D | 互評、回報、我的行程、管理後台、條款與隱私權頁 | 簡妤安 | 114306051-prog |

各自的詳細工作在 `docs/tasks/`（第二輪看 `round2-*.md`）：
`A-foundation-auth.md`、`B-trips.md`、`C-chat-status.md`、`D-reviews-admin.md`。

---

## 2. 開發順序

| 階段 | 誰 | 內容 | 開始條件 |
| --- | --- | --- | --- |
| 第 0 階段：地基 | A | 資料表與權限（RLS）、共用型別、Supabase 連線、資料存取層、測試資料、登入 | 立即開始 |
| 第 1 階段：功能 | B、C、D 同時進行 | 各自把負責的頁面從假資料改成真資料 | 地基 PR 合併進 `main` 後 |
| 第 2 階段：整合 | A 主導，全員測試 | 合併、部署、跑完整流程、修錯 | B、C、D 都合併後 |
| 第二輪 第 0 步 | A | 資料庫變更（申請狀態、到場、路線、平均評分、上車點座標）、規格與隱私權文字 | 立即開始 |
| 第二輪 第 1 步 | B、C、D 同時進行 | 見 `docs/tasks/round2-*.md` | 第二輪第 0 步合併後 |
| 第二輪 第 2 步 | 全員 | 整合、第二次實測 | B、C、D 都合併後 |

**第 0 階段完成前，B、C、D 不要開始寫程式**，可以先讀規格、在 demo 上熟悉自己的頁面。

---

## 3. Git 規則

- **永遠不要直接推到 `main`**，也不要合併自己的 PR。只有 A 能合併。
- 分支命名：`<代號>/<簡短英文描述>`，例如 `B/join-trip`、`C/chat-realtime`、`D/admin-page`。
- 一個分支只做一件事；一個 PR 最好在 400 行變更以內（不含 `package-lock.json`），太大就拆。
- Commit 訊息格式：`<代號>: <做了什麼>`，例如 `B: 新增 join_trip 資料庫函式`。
- 開 PR 前先同步最新 `main`：`git pull origin main`，有衝突就在自己的分支解決。
- 不要 force push 到別人的分支；不要刪除或改寫已經合併的 commit。

---

## 4. 檔案擁有權

只能修改**自己代號擁有的檔案**。每個人只能新增自己的檔案，不要動別人的。

| 路徑 | 擁有者 |
| --- | --- |
| `docs/`、`CONTRIBUTING.md`、`CLAUDE.md`、`AGENTS.md`、`GEMINI.md`、`HANDOFF.md`、`.github/` | A |
| `package.json`、`package-lock.json`、`next.config.ts`、`tsconfig.json`、`eslint.config.mjs` | A |
| `src/app/layout.tsx`、`src/app/globals.css`、`src/app/(app)/layout.tsx` | A |
| `src/app/login/`、`src/app/onboarding/`、`src/app/(app)/password/` | A |
| `src/components/ui.tsx`、`src/components/DemoBanner.tsx`、`src/lib/format.ts` | A |
| `src/proxy.ts`、`src/lib/supabase/`、`src/lib/data/types.ts`、`src/lib/data/auth.ts`、`src/lib/data/hooks.ts`、`src/lib/data/mock-views.ts`、`src/lib/store.ts`、`src/mock/` | A |
| `supabase/migrations/*_a_*.sql`、`supabase/seed.sql`、`.env.example` | A |
| `src/app/(app)/page.tsx`、`src/app/(app)/trips/new/` | B |
| `src/app/(app)/trips/[id]/page.tsx`、`src/app/(app)/trips/[id]/TripDetail.tsx` | B |
| `src/components/Trip.tsx`、`src/components/MapView.tsx`、`src/components/MapPicker.tsx` | B |
| `src/lib/data/trips.ts`、`supabase/migrations/*_b_*.sql` | B |
| `src/app/(app)/trips/[id]/chat/`、`src/app/(app)/chats/`（聊天列表） | C |
| `src/lib/data/chat.ts`、`supabase/migrations/*_c_*.sql` | C |
| `src/app/(app)/trips/[id]/review/`、`src/app/(app)/me/`、`src/app/(app)/admin/` | D |
| `src/app/terms/`、`src/app/privacy/` | D |
| `src/lib/data/reviews.ts`、`src/lib/data/admin.ts`、`supabase/migrations/*_d_*.sql` | D |
| `src/lib/data/ratings.ts`（平均評分，第二輪） | A |
| `src/lib/data/notifications.ts`（App 內通知與未讀狀態） | A |
| `src/app/(app)/trips/[id]/ride/`、`src/lib/data/ride.ts`（小車車與路線，第二輪） | D |

規則：

- A 可在 Allison 明確授權的範圍內進行跨擁有權整合修正，須在 PR 列出授權範圍；檔案原擁有者不變，仍須開分支、檢查與 PR，不得直接推送 main。本次 `A/integration-fixes` 限定修正 B 首頁、D 我的行程與管理後台的 sticky 間距，以及 D 我的行程的過期申請顯示與排序。
- 需要新的共用元件：先放在 `src/components/<代號>/` 自己用；如果其他人也需要，開 Issue 請 A 移到共用區。
- 需要改共用檔案（例如 `ui.tsx` 多一個按鈕樣式、`types.ts` 多一個欄位）：開 Issue 給 A，說明原因，**不要自己改**。
- 不在表上的新檔案：放在自己負責的資料夾內；不確定就問。
- 不要新增 npm 套件；確實需要時開 Issue 給 A。

---

## 5. 資料庫規則（Supabase）

- **所有資料表、欄位、RLS 權限由 A 在第 0 階段建立。** B、C、D 不新增或修改資料表與欄位；需要時開 Issue 給 A。
- B、C、D 只寫**自己功能的資料庫函式**（RPC），放在自己代號的 migration 檔。
- Migration 檔名：`supabase/migrations/<YYYYMMDDHHMMSS>_<代號小寫>_<描述>.sql`，例如 `20261201103000_b_join_trip.sql`。
- 已經合併進 `main` 的 migration **永遠不要修改**；要改就新增一個 migration。
- 會修改資料的動作（加團、停止招募、完成、評分、回報處理）一律寫成資料庫函式，在函式內：
  - 用 `auth.uid()` 確認呼叫者身分與權限（例如只有主揪能停止招募）；
  - 檢查所有規格條件，不靠畫面按鈕是否顯示；
  - 需要防止同時操作時，用 `select ... for update` 鎖定行程列；
  - 失敗時回傳清楚的中文原因，不要只丟出錯誤代碼。
- 函式若使用 `security definer`，必須設定 `set search_path = ''`，函式內的資料表一律寫完整名稱（例如 `public.trips`），並在函式開頭檢查權限。
- **每位組員用自己的免費 Supabase 專案開發測試**（dev 專案），套用 `supabase/migrations/` 與 `supabase/seed.sql`。
  正式（production）專案只有 A 能存取，任何人都不要把正式專案的金鑰放進自己的電腦。
- 詳細設定步驟見 `docs/dev-setup.md`（由 A 在第 0 階段撰寫）。

---

## 6. 程式規則

- Next.js（App Router）＋ TypeScript。這是 Next.js 16，和舊版不同，寫程式前先看 `AGENTS.md` 的提醒。
- **頁面不可以直接呼叫 Supabase**，一律透過 `src/lib/data/<模組>.ts` 的函式；這樣資料來源換掉時，頁面不用改。
- 頁面讀資料用 `useData(() => 函式(...), [依賴])`（`src/lib/data/hooks.ts`）；資料函式寫入成功後呼叫 `emitDataChanged()`，畫面會自動重新讀取。
- 把自己的模組改成 Supabase 時，**函式名稱、參數與回傳的資料形狀（`types.ts`）不要改**；「我」相關的欄位（`isMe`、`myRole`、`isMine`…）在資料函式裡用目前登入者算好。
- 共用型別放 `src/lib/data/types.ts`，不要在各處重複定義。
- 資料函式回傳格式統一為 `{ ok: true, ... }` 或 `{ ok: false, reason: "中文原因" }`，頁面用 `toast` 顯示 `reason`。
- 不要使用 `any`；不要留下 `console.log`。
- 介面一律繁體中文，以手機寬度（約 375px）為主；使用 `src/components/ui.tsx` 現有元件與黑白灰風格。
- 文案寫「已驗證政大信箱」，不寫「已驗證政大學生」。
- 不做規格標為「第二版」的功能；不經手金流、不串接叫車服務。

---

## 7. 開 PR 前的檢查（AI 必須逐項確認並在 PR 內打勾）

- [ ] 只修改了自己代號擁有的檔案（第 4 節）
- [ ] 已同步最新 `main`，沒有衝突
- [ ] `npm run lint` 沒有錯誤
- [ ] `npm run build` 成功
- [ ] 在自己的 dev Supabase 專案套用全部 migration 後，手機寬度實測過任務檔的驗收項目
- [ ] 沒有提交任何金鑰、密碼或 `.env.local`
- [ ] PR 說明已依範本填寫（`.github/pull_request_template.md`），附手機寬度截圖

---

## 8. 安全與個資

- 金鑰、密碼只放在 `.env.local`（不會被提交）與 Vercel 設定頁；需要的變數名稱寫進 `.env.example`（只寫名稱、不寫值）。
- 不要把金鑰、密碼、真實同學的信箱或聊天內容貼到 Issue、PR、群組或 AI 對話中。
- 測試資料一律用假名與假信箱（例如 `test-b1@nccu.edu.tw`）。
- `service_role` 金鑰只能在伺服器端使用，絕對不能出現在前端程式碼。

---

## 9. 溝通

- **問題與需求**：開 GitHub Issue，標題加代號，例如 `[B] 需要在 trips 加 destination_lat 欄位`。
  標籤：`question`（規格問題）、`shared-change`（要改共用檔案）、`bug`。
- **規格變更**只由 A 決定並更新 `docs/spec.md`；其他人不要改規格。
- 每週一次 15 分鐘進度會：完成了什麼、卡在哪、這週要做什麼。

---

## 10. 整合者（A）流程

1. 每個 PR 先看「Files changed」，確認沒有改到別人的檔案。
2. 看 Vercel 自動產生的預覽網址（Preview），用手機跑一次該 PR 的驗收項目。
3. 檢查 migration：檔名正確、沒有改到已合併的 migration、函式有檢查權限。
4. 合併時選 **Squash and merge**，合併後通知其他人 `git pull`。
5. 有 migration 的 PR 合併後，把新的 migration 套用到正式 Supabase 專案。
6. 合併順序：先合併有 migration 的 PR，再合併只有畫面的 PR；同時有多個 migration 時依檔名時間順序。
