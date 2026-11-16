# 一起搭 — 開發說明

政大學生計程車共乘媒合網頁 App（PWA）。完整規格在 `docs/spec.md`，所有功能、資料表、狀態與規則以它為準；規格沒寫到的事先問，不要自己決定。

## 技術
- Next.js（App Router）+ TypeScript，部署在 Vercel
- Supabase：Email OTP 登入、PostgreSQL、Realtime（聊天室）
- 驗證碼信件經 Supabase 自訂 SMTP（專案專用 Gmail）寄出
- 資料庫結構一律寫成 `supabase/migrations/` 裡的 SQL migration

## 開發方式
- 依 `docs/spec.md`「交付批次與驗收」分 4 批做，一次只做一批；每批完成後列出驗收步驟，等使用者測完再進下一批。
- 規則在資料庫層執行：每張表開 RLS；加團走 `join_trip` 資料庫函式（同一交易內鎖定行程列並檢查狀態、時間、容量、性別、重複）。
- 只接受 `@nccu.edu.tw` 信箱，前端與後端都要檢查。
- 介面文案寫「已驗證政大信箱」，不寫「已驗證政大學生」。
- 介面使用繁體中文，以手機寬度為主。

## 不要做
- 不要把金鑰、密碼、`.env.local` 提交到 git；需要的環境變數寫進 `.env.example`（只放名稱）。
- 不要做規格標為「第二版」的功能。
- 不要經手金流或串接叫車服務。
