# 交接說明（HANDOFF）

給下一位接手的人或 AI。最後更新：2026-12-03，`main` 在 PR #39 合併後。
先讀 `CONTRIBUTING.md`、`docs/spec.md`、`docs/tasks/round3-fixes.md`，再讀這份。

## 時程
- **12/5**：問題 10、11、13 截止　**12/6 23:59 功能凍結**，之後只修錯　報告前測試見 `docs/test-plan.md`

## A（整合者）已完成
| 問題 | 內容 | PR |
| --- | --- | --- |
| 2、3 | Realtime（trips、trip_members）、App 開著時的通知與未讀 | #24 等 |
| 8、9 | 地圖淡彩；拿掉試作橫幅、PWA、中文錯誤頁、移除假資料 | #30、#36 |
| 11 | 登入後回到原網址（`?next=` 一路帶到 onboarding）、連結預覽 | #38 |
| 12 | 未讀 hook（聊天／行程分開）、導覽列「聊天」分頁 | #37、#39 |

## 還沒做（依優先順序）
1. **B**：問題 11「分享邀請」按鈕、問題 10 行程明細的「已過出發時間」、問題 13 首頁還留一個「＋ 開團」。
2. **D**：問題 10 我的行程的「已過出發時間」。
3. **A（手動，密碼由 Allison 輸入）**：問題 1 正式專案設定 Gmail SMTP 與 6 位數驗證碼範本（作法同 dev 專案：Authentication → SMTP Settings → Templates）。
4. **A**：正式專案要執行所有還沒套用的 migration，最新一份是 `20261203090000_c_list_my_chats.sql`（聊天列表需要）。
5. **C**：清掉 `src/app/(app)/chats/` 裡的開發用檔案（`list-my-chats.sql`、`unread.mjs`、`README.md`、`screenshots/`）。
6. 待決定：同一人 `@nccu.edu.tw` 與 `@g.nccu.edu.tw` 被當成兩個帳號（目前只在登入頁提示固定用同一個）。

## 重要技術決策（改之前先問 A）
- **頁面不直接呼叫 Supabase**：一律透過 `src/lib/data/<模組>.ts`，回傳 `{ ok, ... } | { ok: false, reason }`；讀資料用 `useData()`，寫入成功呼叫 `emitDataChanged()`。
- **規則在資料庫**：每張表開 RLS；寫入一律走 RPC（`security definer` + `set search_path = ''` + 函式內檢查權限）。已合併的 migration 不改，只新增。
- **未讀數**存在瀏覽器（`localStorage`，每帳號一份、只存數字）；`(app)/layout.tsx` 呼叫一次 `useAppNotifications`，其他頁面用 `useUnreadByTrip()`／`useChatUnreadCount()`／`useTripUnreadCount()`。
- **`safeNextPath()`**（`auth.ts`）只接受單一 `/` 開頭的站內路徑，擋 `//`、`\`、外部網址、`javascript:`，也不回到 `/login`、`/onboarding`。
- **連結預覽**全站共用一張圖（`opengraph-image.tsx`，下載思源黑體子集），不放行程資訊；`metadataBase` 正式用 `https://yiqida.vercel.app`。
- **開發測試登入**：`.env.local` 設 `NEXT_PUBLIC_DEV_LOGIN=true` 才出現，正式環境不設；測試帳號由 `supabase/seed.sql` 建立（只在 dev 專案執行）。
- 地圖用 OpenStreetMap／Nominatim（免金鑰、有流量限制）；試辦人數變多要換有額度的服務。

## 怎麼開發與測試
- 環境：`docs/dev-setup.md`（自己的 dev Supabase 專案 → 依序跑 migration 與 seed → 測試帳號 `test-a1@nccu.edu.tw`～，密碼 `yiqida-dev-1234`）。
- 每次：`npm run lint`、`npm run build`，手機寬度實測；兩人互動用一般視窗＋無痕視窗。
- Windows PowerShell 若擋 `npm`，改用 `npm.cmd`。

## 已知限制
- Vercel **預覽網址有 Deployment Protection**，LINE／opengraph.xyz 抓不到，連結預覽要在正式網址測。
- Supabase 免費專案**一週沒人用會暫停**，到首頁按 Restore；試辦前要決定是否升級。
- dev 專案的內建寄信一小時只能寄幾封；要測驗證碼得設定 SMTP，平常用開發測試登入。
