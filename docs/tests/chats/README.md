# C 聊天列表（問題 12）

> 頁面程式在 `src/app/(app)/chats/`（C）；這個資料夾只放測試與截圖，不會被打包進網站。

`ChatList.tsx` 已完成列表、空畫面、最新訊息、狀態與未讀徽章呈現，
並訂閱訊息／行程／成員變動。資料由 `list_my_chats()` 一次查詢，沿用 RLS。

`page.tsx` 開放 `/chats`，以 A 的 `useUnreadByTrip()` 傳入共用未讀狀態。
每團只顯示 `unread[chat.id]?.chat ?? 0`，不累加 `trip`；進入聊天室後由 layout
自動清除，不建立另一套未讀紀錄。導覽列與分類計數由 A 的 PR #37 提供。

套用 migration 後，以隔離測試庫執行本資料夾的 `list-my-chats.sql`，全部測試交易最後回滾。
從專案根目錄執行 `node docs/tests/chats/unread.mjs`，可用假資料驗證
頁面接上共用 store、只顯示 chat 計數，以及 layout 清除後徽章消失。
實際兩帳號訊息推送與手機驗收仍需在套用 migration 的 dev 環境執行。
