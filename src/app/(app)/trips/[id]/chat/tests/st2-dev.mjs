// 只對明確指定的 dev 專案、已建立的 [C-ST2] 測試團執行；不建立／刪除帳號或行程。
import assert from "node:assert/strict";
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (process.argv.includes("--help")) {
  console.log("C_DEV_PROJECT_REF=<確認過的 dev ref> C_TEST_CONFIG=<本機 JSON 絕對路徑> node 'src/app/(app)/trips/[id]/chat/tests/st2-dev.mjs'\n需先閱讀同目錄 ST2-R1-R3.md；寫入 3×20 或 4×20 則假訊息，不能代替手機驗收。");
  process.exit(0);
}
let config;
try { config = JSON.parse(fs.readFileSync(process.env.C_TEST_CONFIG, "utf8")); }
catch { console.error("請用 C_TEST_CONFIG 指定有效的本機 JSON 設定；格式見 ST2-R1-R3.md。"); process.exit(1); }
assert.equal(config.devOnly, true, "必須明確標記 devOnly");
const url = new URL(config.url);
assert.equal(url.protocol, "https:");
assert.match(url.hostname, /^[a-z0-9]{20}\.supabase\.co$/);
assert.equal(url.hostname.split(".")[0], process.env.C_DEV_PROJECT_REF, "dev ref 與網址必須完全一致");
assert.match(config.tripId, /^[0-9a-f-]{36}$/i);
assert.ok(config.key.startsWith("sb_publishable_") || (() => {
  try { return JSON.parse(Buffer.from(config.key.split(".")[1], "base64url").toString()).role === "anon"; }
  catch { return false; }
})(), "只接受 publishable／anon key");
assert.ok([3, 4].includes(config.accounts.length));
assert.equal(new Set(config.accounts.map((account) => account.email)).size, config.accounts.length);
assert.ok(config.accounts.every((account) => /^test-[a-z0-9-]+@(g\.)?nccu\.edu\.tw$/i.test(account.email) && account.password));
const clients = config.accounts.map(() => createClient(config.url, config.key, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(10_000) }) },
}));
const channels = [];
const run = `C-ST2-${Date.now()}`;
const expected = config.accounts.length * 20;
const received = clients.map(() => new Set());
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function checked(query, label) {
  const result = await query;
  if (result.error) throw new Error(`${label}失敗（${result.error.code ?? result.error.status ?? "network"}）`);
  return result.data;
}
try {
  const users = await Promise.all(clients.map(async (db, index) => {
    const data = await checked(db.auth.signInWithPassword(config.accounts[index]), `帳號 ${index + 1} 登入`);
    return data.user.id;
  }));
  assert.equal(new Set(users).size, clients.length);
  // 寫入前每一個登入者都檢查標記及資格，避免對不相干的團灌訊息。
  await Promise.all(clients.map(async (db, index) => {
    const trip = await checked(db.from("trips").select("note,status").eq("id", config.tripId).single(), "確認測試團");
    assert.ok(trip.note.includes("[C-ST2]") && ["recruiting", "closed"].includes(trip.status));
    const mine = await checked(db.from("trip_members").select("status").eq("trip_id", config.tripId).eq("user_id", users[index]).single(), "確認已加入");
    assert.equal(mine.status, "joined");
  }));
  await Promise.all(clients.map((db, index) => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`客戶端 ${index + 1} 訂閱逾時`)), 15_000);
    const channel = db.channel(`${run}-${index}`).on("postgres_changes", {
      event: "INSERT", schema: "public", table: "messages", filter: `trip_id=eq.${config.tripId}`,
    }, ({ new: row }) => { if (row.content.startsWith(`${run}:`)) received[index].add(row.content); })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") { clearTimeout(timeout); resolve(); }
        if (["CHANNEL_ERROR", "TIMED_OUT"].includes(status)) { clearTimeout(timeout); reject(new Error(`客戶端 ${index + 1} 訂閱失敗`)); }
      });
    channels.push([db, channel]);
  })));
  const started = Date.now();
  await Promise.all(clients.map(async (db, index) => {
    for (let sequence = 1; sequence <= 20; sequence++) {
      const content = `${run}:${index + 1}:${String(sequence).padStart(2, "0")}`;
      await checked(db.from("messages").insert({ trip_id: config.tripId, content }), "傳送假訊息");
      if (sequence < 20) await sleep(1500);
    }
  }));
  const sendMs = Date.now() - started;
  for (let attempt = 0; attempt < 20 && received.some((items) => items.size !== expected); attempt++) await sleep(500);
  const counts = await Promise.all(clients.map(async (db) => {
    const rows = await checked(db.from("messages").select("content").eq("trip_id", config.tripId).like("content", `${run}:%`), "核對資料庫");
    return new Set(rows.map((row) => row.content)).size;
  }));
  const passed = sendMs <= 60_000 && counts.every((count) => count === expected) && received.every((items) => items.size === expected);
  console.log(JSON.stringify({ run, scope: "Node 客戶端，非手機畫面驗收", clients: clients.length, expected, sendMs, databaseCounts: counts, realtimeCounts: received.map((items) => items.size), passed }, null, 2));
  if (!passed) process.exitCode = 1;
} catch (error) {
  // 不輸出設定、登入資料或原始 API 回應。
  console.error(`測試中止：${error instanceof assert.AssertionError ? "dev 專案／測試團／帳號資格檢查未通過" : error instanceof Error ? error.message : "未知錯誤"}`);
  process.exitCode = 1;
} finally {
  await Promise.allSettled(channels.map(([db, channel]) => db.removeChannel(channel)));
  clients.forEach((db) => db.auth.stopAutoRefresh());
}
