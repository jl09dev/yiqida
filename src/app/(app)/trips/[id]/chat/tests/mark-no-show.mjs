// 真正頁面與 chat RPC 的假資料測試；從專案根目錄執行，不使用遠端金鑰。
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
function load(file, imports) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, { exports, require: (name) => imports[name] ?? require(name) });
  return exports;
}
let reply = { data: { ok: false, reason: "已確認到場的成員不能標記未到場" }, error: null };
let refreshed = 0, calls = 0;
const chat = load("src/lib/data/chat.ts", {
  "@/lib/supabase/client": { getSupabase: () => ({ rpc: async (name, args) => {
    assert.equal(name, "mark_no_show"); assert.equal(args.p_trip_id, "trip"); assert.equal(args.p_user_id, "missing");
    calls++; return reply;
  } }) }, "./hooks": { emitDataChanged: () => refreshed++ },
});
const members = [
  { userId: "host", nickname: "測試主揪", role: "host", status: "joined", isMe: true, arrivedAt: "2026-12-05T00:00:00Z" },
  { userId: "arrived", nickname: "已到場者", role: "member", status: "joined", isMe: false, arrivedAt: "2026-12-05T00:00:00Z" },
  { userId: "missing", nickname: "缺席測試者", role: "member", status: "joined", isMe: false, arrivedAt: null },
];
const trip = { id: "trip", pickup: "main_gate", destination: "動物園站", departAt: "2026-12-05T00:00:00Z", status: "closed", host: { id: "host" }, myRole: "host", myStatus: "joined", members, maxMembers: 3 };
const states = [];
let stateIndex, dataIndex;
const ui = Object.fromEntries(["Avatar", "Empty", "Splash", "StatusBadge", "TopBar"].map((name) => [name, () => null]));
ui.Button = function Button({ children, block, ...props }) { return React.createElement("button", { ...props, className: block ? "w-full" : undefined }, children); };
ui.Sheet = function Sheet({ open, title, children }) { return open ? React.createElement("section", null, title, children) : null; };
ui.toast = () => {}; ui.cx = () => "";
const Page = load("src/app/(app)/trips/[id]/chat/TripChat.tsx", {
  react: { ...React, useEffect: () => {}, useRef: () => ({ current: null }), useState: (initial) => {
    const i = stateIndex++; if (!(i in states)) states[i] = initial;
    return [states[i], (value) => { states[i] = typeof value === "function" ? value(states[i]) : value; }];
  } }, "next/navigation": { useParams: () => ({ id: "trip" }), useRouter: () => ({}) },
  "next/link": { __esModule: true, default: ({ children }) => React.createElement("a", null, children) },
  "@/components/ui": ui, "@/lib/format": { MEMBER_STATUS: {}, pickupShort: () => "正門", tripTime: () => "" },
  "@/lib/data/chat": chat, "@/lib/data/ratings": {}, "@/lib/data/trips": {},
  "@/lib/data/hooks": { useNow: () => 1, useData: () => [
    { data: { trip } }, { data: { members } }, { data: { summaries: [] } }, { data: { messages: [] } },
  ][dataIndex++] },
}).default;
function tree() { stateIndex = 0; dataIndex = 0; return Page(); }
const html = () => renderToStaticMarkup(tree());
function find(node, test) {
  if (!node || typeof node !== "object") return;
  if (test(node)) return node;
  for (const child of React.Children.toArray(node.props?.children)) { const hit = find(child, test); if (hit) return hit; }
}
assert.equal((html().match(/>標記未到場</g) ?? []).length, 1, "只有未到場的其他 joined 成員有標記按鈕");
find(tree(), (node) => node.type === "button" && node.props.children === "標記未到場").props.onClick();
assert.ok(html().includes("確定 缺席測試者 沒來嗎？標記後他會被記一次未到場，而且不能評分。"));
const confirm = () => find(tree(), (node) => node.props?.title === "標記未到場？");
await confirm().props.onConfirm();
assert.ok(html().includes('role="alert"')); assert.equal(states[1], "no-show"); assert.equal(states[3], false);
assert.equal(refreshed, 0);
reply = { data: { ok: true }, error: null };
await confirm().props.onConfirm();
assert.equal(refreshed, 1); assert.equal(states[1], null); assert.equal(calls, 2);
members[2].status = "no_show";
assert.ok(html().includes("已標記未到場"));
assert.equal(find(tree(), (node) => node.props.children === "標記出發")?.props.disabled, false);
trip.myRole = "member"; trip.myStatus = "no_show"; members[0].isMe = false; members[2].isMe = true;
assert.ok(html().includes("你已被標記未到場")); assert.ok(!html().includes("我到了"));
assert.ok(!html().includes("退出行程"));
trip.status = "completed"; assert.ok(!html().includes("去互評"));
console.log("PASS: 標記入口、確認文案、RPC 參數、失敗保留／可重試、成功刷新、缺席者提示及出發解鎖");
