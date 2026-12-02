"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { onDataChanged } from "./hooks";

type Row = Record<string, unknown>;
type Change = RealtimePostgresChangesPayload<Row>;
type Notice = { tripId: string; text: string };
type Unread = Record<string, number>;
const EMPTY: Unread = {};
const memberStatuses = new Set(["joined", "completed", "no_show"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 每帳號分開保存；不存聊天內容、名字、信箱。儲存失敗時仍可在記憶體中使用。 */
function createUnreadStore(userId: string | null) {
  let counts: Unread = EMPTY;
  const seen = new Set<string>();
  const listeners = new Set<() => void>();
  const key = `yiqida:unread:v1:${userId}`;
  const publish = () => {
    try { localStorage.setItem(key, JSON.stringify({ counts, seen: [...seen] })); } catch { /* 私密模式或額度不足 */ }
    listeners.forEach((listener) => listener());
  };
  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    snapshot: () => counts,
    load() {
      try {
        const raw = JSON.parse(localStorage.getItem(key) ?? "null");
        if (raw && typeof raw.counts === "object" && raw.counts !== null) {
          counts = Object.fromEntries(Object.entries(raw.counts).filter(([id, n]) => uuid.test(id) && Number.isSafeInteger(n) && Number(n) > 0)) as Unread;
          if (Array.isArray(raw.seen)) raw.seen.filter((id: unknown) => typeof id === "string").slice(-500).forEach((id: string) => seen.add(id));
        }
      } catch { counts = EMPTY; }
      listeners.forEach((listener) => listener());
    },
    record(tripId: string, eventId: string, reading: boolean) {
      if (seen.has(eventId)) return false;
      seen.add(eventId);
      if (seen.size > 500) seen.delete(seen.values().next().value!);
      if (!reading) counts = { ...counts, [tripId]: Math.min(9999, (counts[tripId] ?? 0) + 1) };
      publish();
      return !reading;
    },
    clear(tripId: string) {
      if (!counts[tripId]) return;
      counts = Object.fromEntries(Object.entries(counts).filter(([id]) => id !== tripId));
      publish();
    },
  };
}

/** 只有 INSERT/UPDATE 使用逐列 RLS；不訂閱 DELETE，也不依賴 payload.old 的非主鍵欄位。 */
export function subscribeNotifications(userId: string, receive: (notice: Notice, eventId: string) => void): () => void {
  const db = getSupabase();
  if (!db) return () => {};
  let stopped = false;
  let ready = false;
  let chain = Promise.resolve();
  let backlog: Change[] = [];
  const trips = new Map<string, { status: string; host_id: string }>();
  const memberships = new Map<string, string>();
  let own = new Map<string, string>();

  async function refresh() {
    const mine = await db!.from("trip_members").select("trip_id,status").eq("user_id", userId);
    const hosted = await db!.from("trips").select("id,status,host_id").eq("host_id", userId);
    if (stopped || mine.error || hosted.error) return false;
    own = new Map((mine.data ?? []).map((row) => [row.trip_id, row.status]));
    const ids = [...new Set([...own.keys(), ...(hosted.data ?? []).map((row) => row.id)])];
    if (!ids.length) return true;
    const [tripRows, memberRows] = await Promise.all([
      db!.from("trips").select("id,status,host_id").in("id", ids),
      db!.from("trip_members").select("trip_id,user_id,status").in("trip_id", ids),
    ]);
    if (stopped || tripRows.error || memberRows.error) return false;
    // 新增基準，不覆蓋已知狀態，避免重讀搶先吃掉排隊中的變更事件。
    for (const row of tripRows.data ?? []) if (!trips.has(row.id)) trips.set(row.id, row);
    for (const row of memberRows.data ?? []) {
      const key = `${row.trip_id}:${row.user_id}`;
      if (!memberships.has(key)) memberships.set(key, row.status);
    }
    return true;
  }

  async function process(change: Change) {
    if (stopped || change.eventType === "DELETE") return;
    const row = change.new;
    const tripId = change.table === "trips" ? row.id : row.trip_id;
    if (typeof tripId !== "string" || !uuid.test(tripId)) return;
    const eventId = `${change.table}:${row.id ?? `${tripId}:${row.user_id}`}:${change.commit_timestamp}`;
    if (change.table === "messages") {
      if (typeof row.sender_id !== "string" || row.sender_id === userId) return;
      // 每次重新確認本人資格，退出／被拒絕後不靠過期的快取授權。
      const mine = await db!.from("trip_members").select("status").eq("trip_id", tripId).eq("user_id", userId).maybeSingle();
      if (!stopped && !mine.error && memberStatuses.has(mine.data?.status)) {
        receive({ tripId, text: "團內有新訊息，點此查看" }, eventId);
      }
    } else if (change.table === "trip_members" && typeof row.user_id === "string" && typeof row.status === "string") {
      const key = `${tripId}:${row.user_id}`;
      const previous = memberships.get(key);
      memberships.set(key, row.status);
      if (row.user_id === userId) { own.set(tripId, row.status); await refresh(); }
      // 重新申請是 UPDATE；同一個 pending 的重送不重複提醒。
      if (row.user_id !== userId && row.status === "pending" && (change.eventType === "INSERT" || previous !== "pending")) {
        const hosted = await db!.from("trips").select("id").eq("id", tripId).eq("host_id", userId).maybeSingle();
        if (!stopped && !hosted.error && hosted.data) receive({ tripId, text: "你的行程有新申請，請到行程明細查看" }, eventId);
      }
    } else if (change.table === "trips" && typeof row.status === "string" && typeof row.host_id === "string") {
      const previous = trips.get(tripId)?.status;
      trips.set(tripId, { status: row.status, host_id: row.host_id });
      if (previous && previous !== row.status) {
        const mine = await db!.from("trip_members").select("status").eq("trip_id", tripId).eq("user_id", userId).maybeSingle();
        if (!stopped && !mine.error && (memberStatuses.has(mine.data?.status) || row.host_id === userId)) {
          receive({ tripId, text: "你參與的行程狀態已更新" }, eventId);
        }
      }
    }
  }
  const enqueue = (change: Change) => {
    if (!ready) { backlog = [...backlog.slice(-199), change]; return; }
    chain = chain.then(() => process(change)).catch(() => { /* 斷線不使頁面崩潰；重連重新確認資格 */ });
  };
  const channel = db.channel(`app-notifications:${userId}:${crypto.randomUUID()}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, enqueue)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "trip_members" }, enqueue)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trip_members" }, enqueue)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "trips" }, enqueue)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trips" }, enqueue)
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        chain = chain.then(async () => {
          if (await refresh()) {
            ready = true;
            const pending = backlog; backlog = [];
            for (const event of pending) await process(event);
          }
        }).catch(() => {});
      }
    });
  const unsubscribe = onDataChanged(() => {
    chain = chain.then(async () => { await refresh(); }).catch(() => {});
  });
  return () => { stopped = true; backlog = []; unsubscribe(); void db.removeChannel(channel); };
}

/** layout 傳入網址即可清除該聊天室未讀，不需改聊天室檔案。 */
export function useAppNotifications(userId: string | null, pathname: string, onNotice: (notice: Notice) => void) {
  const store = useMemo(() => createUnreadStore(userId), [userId]);
  const counts = useSyncExternalStore(store.subscribe, store.snapshot, () => EMPTY);
  const current = useRef({ pathname, onNotice });
  useEffect(() => { current.current = { pathname, onNotice }; }, [pathname, onNotice]);
  useEffect(() => {
    if (!userId) return;
    store.load();
    const clearCurrent = () => {
      const tripId = /^\/trips\/([^/]+)\/chat\/?$/.exec(current.current.pathname)?.[1];
      if (tripId) store.clear(tripId);
    };
    clearCurrent();
    return subscribeNotifications(userId, (notice, eventId) => {
      const reading = current.current.pathname === `/trips/${notice.tripId}/chat` || current.current.pathname === `/trips/${notice.tripId}/chat/`;
      if (store.record(notice.tripId, eventId, reading)) current.current.onNotice(notice);
    });
  }, [userId, store]);
  useEffect(() => {
    const tripId = /^\/trips\/([^/]+)\/chat\/?$/.exec(pathname)?.[1];
    if (tripId) store.clear(tripId);
  }, [pathname, store]);
  return Object.values(counts).reduce((total, count) => total + count, 0);
}
