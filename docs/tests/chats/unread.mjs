// 實際頁面＋A 未讀 store 的整合驗證；假資料，不使用金鑰或遠端連線。
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const tripId = "cccccccc-0012-4000-b000-000000000001";
const tripOnlyId = "cccccccc-0012-4000-b000-000000000002";
const effects = [];
const subscriptions = new Set();
const saved = JSON.stringify({ counts: {
  [tripId]: { chat: 3, trip: 8 }, [tripOnlyId]: { chat: 0, trip: 5 },
}, seen: [] });
const react = { ...React,
  useEffect: (fn) => effects.push(fn), useRef: (current) => ({ current }),
  useSyncExternalStore: (subscribe, snapshot) => {
    subscriptions.add(subscribe); return snapshot();
  },
};
function compile(file, imports) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, { exports, require: (name) => name === "react" ? react : imports[name] ?? require(name),
    localStorage: { getItem: () => saved, setItem: () => {} },
  });
  return exports;
}
const notifications = compile("src/lib/data/notifications.ts", {
  "@/lib/supabase/client": { getSupabase: () => null }, "./hooks": {},
});
const runEffects = () => effects.splice(0).forEach((fn) => fn());
notifications.useAppNotifications("fake-user", "/chats", () => {});
runEffects();
const ui = {
  TopBar: () => null, StatusBadge: () => null,
  Splash: () => null, Empty: ({ children }) => React.createElement("div", null, children),
};
const ChatList = compile("src/app/(app)/chats/ChatList.tsx", {
  "next/link": { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) },
  "@/components/ui": ui, "@/lib/format": { tripTime: () => "測試時間" },
  "@/lib/data/chat": { subscribeChatList: () => () => {} },
  "@/lib/data/hooks": { useNow: () => 1, useData: () => ({ loading: false, error: null, data: { chats:
    [tripId, tripOnlyId].map((id) => ({ id, destination: "假資料目的地", departAt: "2026-12-03T01:00:00Z", status: "closed", lastMessage: null })),
  } }) },
}).default;
const Page = compile("src/app/(app)/chats/page.tsx", {
  "@/lib/data/notifications": notifications, "./ChatList": { __esModule: true, default: ChatList },
}).default;
const render = () => renderToStaticMarkup(React.createElement(Page));
let html = render();
assert.ok(html.includes('aria-label="3 則未讀訊息"'), "頁面從 A 共用 store 取得 chat=3");
assert.equal((html.match(/則未讀訊息/g) ?? []).length, 1, "trip-only 與零 chat 都不顯示徽章");
assert.ok(!html.includes('aria-label="11 則未讀訊息"'), "不累加 trip 計數");
assert.ok(html.includes(`/trips/${tripId}/chat`), "連結進入正確聊天室");
runEffects();
let updates = 0;
const cleanup = [...subscriptions].map((subscribe) => subscribe(() => updates++));
notifications.useAppNotifications("fake-user", `/trips/${tripId}/chat`, () => {});
runEffects();
assert.ok(updates > 0, "layout 清除後通知共用 store 訂閱者更新");
html = render();
assert.ok(!html.includes("則未讀訊息"), "回到列表後徽章消失，C 不自行清除");
assert.equal(notifications.useUnreadByTrip()[tripOnlyId].trip, 5, "其他團的行程未讀保留");
cleanup.forEach((fn) => fn());
console.log("PASS: /chats 共用未讀串接、chat/trip 分離及 layout 清除整合驗證");
