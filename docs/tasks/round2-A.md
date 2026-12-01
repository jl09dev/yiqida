# 第二輪任務 A：資料庫變更、正式環境、實測

負責人：A（Allison）。先讀 `CONTRIBUTING.md` 與 `docs/spec.md` 的「第二輪功能」。

**第 0 步要最先完成並合併**，B、C、D 才能開工。

---

## 第 0 步：第二輪地基（分支 `A/round2-db`，migration 檔名含 `_a_`）

1. **成員狀態加入申請流程**
   - `trip_members.status` 允許 `pending`（申請中）與 `rejected`（被拒絕）。
   - 狀態限制條件、`left_at` 規則一併調整；同一人同一行程仍只能一筆紀錄。
   - `is_trip_member()` 改成只算 `joined`、`completed`、`no_show`：**申請中與被拒絕的人看不到聊天室與訊息**。
   - 行程明細仍要讓申請者看到自己的申請狀態（確認 trips／trip_members 的讀取權限）。
2. **到場確認欄位**：`trip_members` 加 `arrived_at`（時間）與 `arrived_by`（`gps` 或 `host`）。只能透過 C 的資料庫函式寫入。
3. **上車點座標**：新增上車點座標（自十、正門、山居的經緯度），讓 C 的函式計算距離。座標由 Allison 在地圖上確認。
4. **路線點資料表** `trip_route_points`：行程、緯度、經度、時間。該團成員與管理者可讀；寫入只能透過 D 的資料庫函式；開啟 Realtime。行程完成 90 天後刪除的方式（排程或手動）寫進 `docs/dev-setup.md` 或規格。
5. **平均評分**：資料庫函式 `get_rating_summaries(user_ids uuid[])`，回傳每人 `avg_score`（四捨五入到一位小數）與 `rating_count`；任何登入者可呼叫，**不回傳單筆評分**。
   前端包裝放 `src/lib/data/ratings.ts`：`getRatingSummaries(userIds)`，給 B 與 D 使用。
6. **型別**：`src/lib/data/types.ts` 加上新狀態、`arrivedAt`、評分摘要、路線點等型別。
7. **測試資料**：`supabase/seed.sql` 加一團有申請中成員、一團已停止招募等待到場、一團已出發有路線點的行程。
8. **自我檢查**：套用全部 migration 與 seed 後，第一輪功能仍正常（`npm run build` 成功）。

## 同時進行：正式環境與第一次實測

- 清除 demo：移除 `src/lib/store.ts`、`src/mock/`、`mock-views.ts`、Demo 標示，`auth.ts` 不再引用假資料。
- 正式 Supabase（`jl09dev's Project` 改名 `yiqida-prod`）：套用全部 migration、設定 Gmail SMTP 與驗證碼信件、啟用只收政大信箱的 Hook、設定自己為管理者。
- Vercel 設定正式專案的網址與金鑰（**不要**設定 `NEXT_PUBLIC_DEV_LOGIN`）。
- 安排第一次實測（見規格「實測計畫」），把問題整理成 GitHub Issues 分給負責的人。

## 第 2 步：整合

- 依 `CONTRIBUTING.md` 第 10 節審核 B、C、D 的 PR。建議合併順序：B → C → D。
- 隱私權政策加入定位說明後，請 D 更新 `/privacy`。
- 安排第二次實測。
