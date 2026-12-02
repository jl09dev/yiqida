"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { onDataChanged } from "./hooks";

type Row = Record<string, unknown>;
type Change = RealtimePostgresChangesPayload<Row>;
type NoticeKind = "chat" | "trip";
type Notice = { tripId: string; text: string; href: string; kind: NoticeKind };
type Unread = Record<string, { chat: number; trip: number }>;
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
          counts = {};
          for (const [id, value] of Object.entries(raw.counts)) {
            if (!uuid.test(id)) continue;
            // 相容舊版總數：無法回推種類，保留為聊天室未讀。
            const saved = typeof value === "number" ? { chat: value, trip: 0 } : value;
            if (!saved || typeof saved !== "object" || !("chat" in saved) || !("trip" in saved)) continue;
            const { chat, trip } = saved;
            if (typeof chat === "number" && typeof trip === "number" && Number.isSafeInteger(chat) && Number.isSafeInteger(trip) && chat >= 0 && trip >= 0) {
              counts[id] = { chat: Math.min(9999, chat), trip: Math.min(9999, trip) };
            }
          }
          if (Array.isArray(raw.seen)) raw.seen.filter((id: unknown) => typeof id === "string").slice(-500).forEach((id: string) => seen.add(id));
        }
      } catch { counts = EMPTY; }
      listeners.forEach((listener) => listener());
    },
    record(tripId: string, eventId: string, reading: boolean, kind: NoticeKind) {
      if (seen.has(eventId)) return false;
      seen.add(eventId);
      if (seen.size > 500) seen.delete(seen.values().next().value!);
      if (!reading) {
        const previous = counts[tripId] ?? { chat: 0, trip: 0 };
        counts = { ...counts, [tripId]: { ...previous, [kind]: Math.min(9999, previous[kind] + 1) } };
      }
      publish();
      return !reading;
    },
    clearPath(pathname: string) {
      const match = /^\/trips\/([^/]+)(\/chat)?\/?$/.exec(pathname);
      if (!match) return;
      const [, tripId, chatPage] = match;
      const previous = counts[tripId];
      if (!previous || (!chatPage && !previous.trip)) return;
      counts = { ...counts };
      if (chatPage || !previous.chat) delete counts[tripId];
      else counts[tripId] = { chat: previous.chat, trip: 0 };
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
        receive({ tripId, text: "團內有新訊息，點此查看", href: `/trips/${tripId}/chat`, kind: "chat" }, eventId);
      }
    } else if (change.table === "trip_members" && typeof row.user_id === "string" && typeof row.status === "string") {
      const key = `${tripId}:${row.user_id}`;
      const previous = memberships.get(key);
      memberships.set(key, row.status);
      if (row.user_id === userId) {
        own.set(tripId, row.status);
        if (previous === "pending" && (row.status === "joined" || row.status === "rejected")) {
          receive({ tripId, text: row.status === "joined" ? "主揪已同意你的申請" : "主揪未同意這次申請", href: `/trips/${tripId}`, kind: "trip" }, eventId);
        }
        await refresh();
      }
      // 重新申請是 UPDATE；同一個 pending 的重送不重複提醒。
      if (row.user_id !== userId && row.status === "pending" && (change.eventType === "INSERT" || previous !== "pending")) {
        const hosted = await db!.from("trips").select("id").eq("id", tripId).eq("host_id", userId).maybeSingle();
        if (!stopped && !hosted.error && hosted.data) receive({ tripId, text: "你的行程有新申請，請到行程明細查看", href: `/trips/${tripId}`, kind: "trip" }, eventId);
      }
    } else if (change.table === "trips" && typeof row.status === "string" && typeof row.host_id === "string") {
      const previous = trips.get(tripId)?.status;
      trips.set(tripId, { status: row.status, host_id: row.host_id });
      if (previous && previous !== row.status) {
        const mine = await db!.from("trip_members").select("status").eq("trip_id", tripId).eq("user_id", userId).maybeSingle();
        if (!stopped && !mine.error && (memberStatuses.has(mine.data?.status) || row.host_id === userId)) {
          receive({ tripId, text: "你參與的行程狀態已更新", href: `/trips/${tripId}/chat`, kind: "chat" }, eventId);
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
    store.clearPath(current.current.pathname);
    return subscribeNotifications(userId, (notice, eventId) => {
      const path = current.current.pathname.replace(/\/$/, "");
      const reading = path === `/trips/${notice.tripId}/chat` || (notice.kind === "trip" && path === notice.href);
      if (store.record(notice.tripId, eventId, reading, notice.kind)) current.current.onNotice(notice);
    });
  }, [userId, store]);
  useEffect(() => {
    store.clearPath(pathname);
  }, [pathname, store]);
  return Object.values(counts).reduce((total, count) => total + count.chat + count.trip, 0);
}
