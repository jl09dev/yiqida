// 本機模擬：執行實際模組與頁面；不能代替手機／飛航模式／鎖屏實測。
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const require = createRequire(import.meta.url);
function load(file, imports, globals = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, { exports, require: (name) => imports[name] ?? require(name), ...globals });
  return exports;
}
const rows = Array.from({ length: 80 }, (_, i) => ({
  id: String(9007199254740993n + BigInt(i)), trip_id: "trip", sender_id: `member-${i % 4}`,
  content: `[ST2]${String(i + 1).padStart(3, "0")}`, created_at: "2026-12-04T00:00:00Z",
}));
let receive, status, removed = 0, refreshes = 0, rpcCalls = 0;
let reply = () => { throw new TypeError("Failed to fetch"); };
const lookups = [];
let databaseRows = rows.slice(0, 20);
const channel = { on(_kind, _filter, fn) { receive = fn; return this; }, subscribe(fn) { status = fn; return this; } };
const db = {
  auth: { getUser: async () => ({ data: { user: { id: "member-0" } } }) },
  channel: () => channel, removeChannel: () => { removed++; },
  rpc: async () => { rpcCalls++; return reply(); },
  from(table) {
    const query = {
      select() { return this; }, eq() { return this; }, in() { return this; }, order() { return this; },
      returns: async () => ({ data: table === "messages" ? databaseRows : [], error: null }),
      maybeSingle: () => new Promise((resolve) => lookups.push(resolve)),
    };
    return query;
  },
};
const chat = load("src/lib/data/chat.ts", {
  "@/lib/supabase/client": { getSupabase: () => db }, "./hooks": { emitDataChanged: () => refreshes++ },
});
const live = [];
const stop = chat.subscribeMessages("trip", (message) => live.push(message));
await Promise.resolve();
status("SUBSCRIBED");
assert.equal(refreshes, 1, "R1：訂閱建立後補讀");
for (const row of rows) receive({ new: row });
lookups.splice(0).reverse().forEach((resolve) => resolve({ data: { nickname: "假資料團員" }, error: null }));
await Promise.resolve();
assert.equal(live.length, 80);

const members = rows.slice(0, 4).map((row) => ({ userId: row.sender_id, nickname: "假資料團員", role: "member", status: "joined", arrivedAt: "2026-12-04T00:00:00Z" }));
const trip = { id: "trip", pickup: "main_gate", destination: "測試目的地", departAt: "2026-12-04T00:00:00Z", status: "closed", myRole: "host", myStatus: "joined", host: { id: "member-0" }, members, maxMembers: 4 };
let dataIndex, stateIndex, states;
const notices = [];
const ui = Object.fromEntries(["Avatar", "Button", "Empty", "Sheet", "Splash", "StatusBadge", "TopBar"].map((name) => [name, ({ children }) => React.createElement("div", null, children)]));
ui.toast = (message) => notices.push(message);
ui.cx = () => "";
const page = load("src/app/(app)/trips/[id]/chat/TripChat.tsx", {
  react: { ...React, useEffect: () => {}, useRef: () => ({ current: null }), useState: (initial) => {
    const i = stateIndex++;
    if (!(i in states)) states[i] = i === 6 ? { tripId: "trip", messages: live } : initial;
    return [states[i], (value) => { states[i] = typeof value === "function" ? value(states[i]) : value; }];
  } },
  "next/link": { __esModule: true, default: ({ children }) => React.createElement("span", null, children) },
  "next/navigation": { useParams: () => ({ id: "trip" }), useRouter: () => ({}) },
  "@/components/ui": ui, "@/lib/format": { MEMBER_STATUS: {}, hhmm: () => "", pickupShort: () => "正門", tripTime: () => "" },
  "@/lib/data/chat": chat, "@/lib/data/ratings": {}, "@/lib/data/trips": {},
  "@/lib/data/hooks": { useNow: () => 1, useData: () => [
    { data: { trip } }, { data: { members } }, { data: { summaries: [] } },
    { data: { messages: databaseRows.map((row) => ({ id: row.id, content: row.content, createdAt: row.created_at })) } },
  ][dataIndex++] },
});
function tree() { dataIndex = 0; stateIndex = 0; return page.default(); }
states = [];
const html = renderToStaticMarkup(tree());
assert.deepEqual(html.match(/\[ST2\]\d{3}/g), rows.map((row) => row.content), "ST2：暱稱回應逆序、歷史重疊時，畫面 80 則不重複且按 ID 排序");
console.log("PASS ST2 本機模擬：80 則逆序回應與重複補讀，畫面排序一致");

const before = refreshes;
status("CHANNEL_ERROR");
databaseRows = rows; // 模擬斷線期間資料庫多出的 60 則。
status("SUBSCRIBED");
assert.equal(refreshes, before + 2);
const history = await chat.listMessages("trip");
assert.equal(history.ok, true);
assert.equal(history.messages.length, 80, "R1：重連補讀可取得斷線期間訊息");
assert.equal((renderToStaticMarkup(tree()).match(/\[ST2\]\d{3}/g) ?? []).length, 80);
stop(); status("SUBSCRIBED");
assert.equal(refreshes, before + 2); assert.equal(removed, 1);
console.log("PASS R1 本機模擬：重連補讀、80 則去重與離開清理");

function find(node, predicate) {
  if (!node || typeof node !== "object") return;
  if (predicate(node)) return node;
  for (const child of React.Children.toArray(node.props?.children)) {
    const found = find(child, predicate); if (found) return found;
  }
}
const depart = () => find(tree(), (node) => node.props?.title === "標記出發？");
await depart().props.onConfirm();
assert.equal(rpcCalls, 1, "R3：失敗不自動重送出發");
assert.equal(states[3], false, "R3：出發失敗解除 busy");
assert.match(notices.at(-1), /連線失敗/);
reply = () => ({ data: { ok: true }, error: null });
await depart().props.onConfirm();
assert.equal(rpcCalls, 2); assert.equal(states[3], false);
const trips = load("src/lib/data/trips.ts", {
  "@/lib/supabase/client": { getSupabase: () => db }, "./hooks": { emitDataChanged: () => {} }, "@/lib/format": {},
});
reply = () => { throw new TypeError("Failed to fetch"); };
const joined = await trips.joinTrip("trip");
assert.equal(joined.ok, false); assert.match(joined.reason, /連線失敗/);
assert.equal(rpcCalls, 3, "R3：加入失敗不自動重試");
console.log("PASS R3 本機模擬：加入／出發斷線顯示錯誤，不自動重送，出發解除 busy 後可再試");

const effects = [], timers = [];
const document = { visibilityState: "visible" };
let writes = 0, positionRequests = 0, state = 0, read = 0;
const ride = load("src/app/(app)/trips/[id]/ride/Ride.tsx", {
  react: { ...React, useEffect: (fn) => effects.push(fn), useState: () => [state++ === 0 ? "trip" : null, () => {}] },
  "next/navigation": { useParams: () => ({ id: "trip" }) }, "@/components/ui": ui, "@/components/D/RouteMap": { RouteMap: () => null },
  "@/lib/data/hooks": { useNow: () => 1, useData: () => ({ reload: () => {}, data: read++ === 0 ? { trip: { status: "departed", myStatus: "joined", myRole: "host" } } : { points: [] } }) },
  "@/lib/data/ride": { subscribeRoute: () => () => {}, recordRoutePoint: async () => { writes++; return { ok: true }; } },
}, { document, window: { setInterval: (fn) => { timers.push(fn); return fn; }, clearInterval: () => {} },
  navigator: { geolocation: { getCurrentPosition: (success) => { positionRequests++; success({ coords: { latitude: 25, longitude: 121 } }); } } },
});
const wrapper = ride.default(); wrapper.type(wrapper.props);
const cleanups = effects.map((fn) => fn()).filter((fn) => typeof fn === "function");
await new Promise(setImmediate);
assert.equal(writes, 1);
document.visibilityState = "hidden";
for (let tick = 0; tick < 4; tick++) timers.forEach((fn) => fn());
assert.equal(positionRequests, 1, "R2：背景 60 秒不請求定位");
document.visibilityState = "visible"; timers.forEach((fn) => fn()); await new Promise(setImmediate);
assert.equal(writes, 2, "R2：回前景下一個排程恢復上傳");
cleanups.forEach((fn) => fn());
console.log("PASS R2 本機模擬：背景四個 15 秒排程暫停定位，回前景恢復；實機定位與路線斷點另驗");
