# C 聊天列表（問題 12，待 A 介面）

`ChatList.tsx` 已完成列表、空畫面、最新訊息、狀態與未讀徽章呈現，
並訂閱訊息／行程／成員變動。資料由 `list_my_chats()` 一次查詢，沿用 RLS。

目前 main 的 `notifications.ts` **尚未匯出 `useUnreadByTrip()`**，因此此分支仍為草稿，
尚未新增 `page.tsx` 對外開放 `/chats`。請先合併 A 的通知介面，再由 C 加上：

```tsx
"use client";
import { useUnreadByTrip } from "@/lib/data/notifications";
import ChatList from "./ChatList";

export default function ChatsPage() {
  const unread = useUnreadByTrip();
  return <ChatList unread={unread} />;
}
```

A 同時需完成導覽列、聊天與行程紅點拆分及擁有權表（見任務檔）。
本分支不修改 A 的共用檔案，也不建立另一套未讀紀錄。

套用 migration 後，以隔離測試庫執行 `list-my-chats.sql`，全部測試交易最後回滾。
實際兩帳號訊息推送、清除未讀、手機截圖與導覽列驗收仍待上述整合完成。
