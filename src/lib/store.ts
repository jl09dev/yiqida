"use client";

/**
 * Demo 狀態管理：資料存在瀏覽器 localStorage，重新整理後還在。
 * 正式版會把這裡的動作改成呼叫 Supabase（例如 joinTrip → join_trip 資料庫函式）。
 */

import { useSyncExternalStore } from "react";
import {
  createSeed,
  ME,
  MAX_ADVANCE_DAYS,
  type DemoData,
  type Gender,
  type GenderPref,
  type PickupId,
  type Profile,
  type Trip,
  type TripStatus,
} from "@/mock/data";

const STORAGE_KEY = "yiqida-demo-v1";

export interface DemoState extends DemoData {
  loggedIn: boolean;
}

let state: DemoState | null = null;
const listeners = new Set<() => void>();

function freshState(): DemoState {
  return { ...createSeed(Date.now()), loggedIn: false };
}

function load(): DemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DemoState;
  } catch {
    /* 讀不到就用新的假資料 */
  }
  return freshState();
}

function getSnapshot(): DemoState {
  if (state === null) state = load();
  return state;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function update(fn: (s: DemoState) => DemoState) {
  state = fn(getSnapshot());
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* 無痕模式等情況存不了，就只留在記憶體 */
  }
  listeners.forEach((l) => l());
}

export function getDemoSnapshot(): DemoState {
  return getSnapshot();
}

/** 伺服器端與第一次 hydrate 時回傳 null，畫面先顯示載入中 */
export function useDemo(): DemoState | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

// ---- 目前時間（每 30 秒更新一次） ----

let nowCache = 0;
const nowListeners = new Set<() => void>();
let nowTimer: ReturnType<typeof setInterval> | null = null;

function subscribeNow(cb: () => void) {
  nowListeners.add(cb);
  if (!nowTimer) {
    nowTimer = setInterval(() => {
      nowCache = Date.now();
      nowListeners.forEach((l) => l());
    }, 30_000);
  }
  return () => {
    nowListeners.delete(cb);
    if (nowListeners.size === 0 && nowTimer) {
      clearInterval(nowTimer);
      nowTimer = null;
    }
  };
}

export function useNow(): number {
  return useSyncExternalStore(
    subscribeNow,
    () => {
      if (nowCache === 0) nowCache = Date.now();
      return nowCache;
    },
    () => 0,
  );
}

function touchNow() {
  nowCache = Date.now();
  return nowCache;
}

// ---- 查詢小工具 ----

export function getProfile(s: DemoState, id: string): Profile | undefined {
  return s.profiles.find((p) => p.id === id);
}

export function getMe(s: DemoState): Profile | undefined {
  return getProfile(s, ME);
}

export function nicknameOf(s: DemoState, id: string | null): string {
  if (!id) return "系統";
  return getProfile(s, id)?.nickname || "（未設定）";
}

/** 團內目前人數：不含已退出 */
export function activeMembers(s: DemoState, tripId: string) {
  return s.members.filter((m) => m.tripId === tripId && m.status !== "left");
}

export function myMembership(s: DemoState, tripId: string) {
  return s.members.find((m) => m.tripId === tripId && m.userId === ME);
}

export function isActiveMember(s: DemoState, tripId: string) {
  const m = myMembership(s, tripId);
  return !!m && m.status !== "left";
}

/** 已完成、但還有同行者沒評的行程 */
export function pendingReviewTrips(s: DemoState) {
  return s.trips.filter((t) => {
    if (t.status !== "completed" || !isActiveMember(s, t.id)) return false;
    return reviewTargets(s, t.id).some((m) => !s.ratings.some((r) => r.tripId === t.id && r.raterId === ME && r.rateeId === m.userId));
  });
}

export function reviewTargets(s: DemoState, tripId: string) {
  return activeMembers(s, tripId).filter((m) => m.userId !== ME);
}

// ---- 動作 ----

const uid = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const nowIso = () => new Date().toISOString();

function systemMessage(tripId: string, content: string) {
  return { id: uid("m"), tripId, senderId: null, content, createdAt: nowIso() };
}

export const NCCU_EMAIL = /^[^\s@]+@nccu\.edu\.tw$/i;

export function login(email: string) {
  const normalized = email.trim().toLowerCase();
  update((s) => {
    const me = getMe(s);
    const profiles =
      me && me.email === normalized
        ? s.profiles
        : [
            ...s.profiles.filter((p) => p.id !== ME),
            // Demo 中登入者同時是管理者，方便看後台；正式版只有指定帳號是管理者
            { id: ME, email: normalized, nickname: "", gender: null, termsAcceptedAt: null, isAdmin: true },
          ];
    return { ...s, profiles, loggedIn: true };
  });
}

export function logout() {
  update((s) => ({ ...s, loggedIn: false }));
}

export function completeOnboarding(nickname: string, gender: Gender) {
  update((s) => ({
    ...s,
    profiles: s.profiles.map((p) =>
      p.id === ME ? { ...p, nickname: nickname.trim(), gender, termsAcceptedAt: nowIso() } : p,
    ),
  }));
}

export function resetDemo() {
  update(() => freshState());
}

export interface NewTripInput {
  pickup: PickupId;
  destination: string;
  destCoord: [number, number] | null;
  departAt: string;
  maxMembers: number;
  genderPref: GenderPref;
  note: string;
}

export type Result = { ok: true; id?: string } | { ok: false; reason: string };

export function createTrip(input: NewTripInput): Result {
  const now = touchNow();
  const t = new Date(input.departAt).getTime();
  if (!input.destination.trim()) return { ok: false, reason: "請填寫目的地" };
  if (!input.destCoord) return { ok: false, reason: "請在地圖上點選下車位置" };
  if (Number.isNaN(t) || t <= now) return { ok: false, reason: "出發時間要晚於現在" };
  if (t > now + MAX_ADVANCE_DAYS * 86400_000) return { ok: false, reason: `最多只能提前 ${MAX_ADVANCE_DAYS} 天開團` };
  if (input.maxMembers < 2 || input.maxMembers > 4) return { ok: false, reason: "人數上限需為 2–4 人" };

  const id = uid("t");
  update((s) => ({
    ...s,
    trips: [
      ...s.trips,
      {
        id,
        hostId: ME,
        pickup: input.pickup,
        destination: input.destination.trim(),
        destCoord: input.destCoord,
        departAt: new Date(t).toISOString(),
        maxMembers: input.maxMembers,
        genderPref: input.genderPref,
        note: input.note.trim(),
        status: "recruiting",
        createdAt: nowIso(),
      },
    ],
    members: [...s.members, { tripId: id, userId: ME, role: "host", status: "joined", joinedAt: nowIso(), leftAt: null }],
    messages: [...s.messages, systemMessage(id, "行程已建立")],
  }));
  return { ok: true, id };
}

/** 模擬 join_trip：依規格順序檢查，任一項失敗就什麼都不改 */
export function joinTrip(tripId: string): Result {
  const s = getSnapshot();
  const now = touchNow();
  const trip = s.trips.find((t) => t.id === tripId);
  const me = getMe(s);
  if (!trip || !me) return { ok: false, reason: "找不到這個行程" };
  if (trip.status !== "recruiting") return { ok: false, reason: "這個團已停止招募" };
  if (new Date(trip.departAt).getTime() <= now) return { ok: false, reason: "出發時間已過" };
  const existing = myMembership(s, tripId);
  if (existing && existing.status === "joined") return { ok: true }; // 重複送出只算一次
  if (activeMembers(s, tripId).length >= trip.maxMembers) return { ok: false, reason: "名額已滿" };
  if (trip.genderPref === "same") {
    const host = getProfile(s, trip.hostId);
    if (!host || host.gender !== me.gender) return { ok: false, reason: "這個團限同性別，與你的性別設定不符" };
  }

  update((st) => ({
    ...st,
    members: existing
      ? st.members.map((m) => (m === existing ? { ...m, status: "joined", joinedAt: nowIso(), leftAt: null } : m))
      : [...st.members, { tripId, userId: ME, role: "member", status: "joined", joinedAt: nowIso(), leftAt: null }],
    messages: [...st.messages, systemMessage(tripId, `${me.nickname} 加入了行程`)],
  }));
  return { ok: true };
}

export function leaveTrip(tripId: string): Result {
  const s = getSnapshot();
  const trip = s.trips.find((t) => t.id === tripId);
  const mine = myMembership(s, tripId);
  if (!trip || !mine || mine.status !== "joined") return { ok: false, reason: "你不在這個團內" };
  if (mine.role === "host") return { ok: false, reason: "主揪不能退出，只能取消整個行程" };
  if (trip.status !== "recruiting" && trip.status !== "closed") return { ok: false, reason: "出發後不能退出" };

  update((st) => ({
    ...st,
    members: st.members.map((m) => (m === mine ? { ...m, status: "left", leftAt: nowIso() } : m)),
    credits:
      trip.status === "closed"
        ? [...st.credits, { id: uid("c"), userId: ME, tripId, type: "left_after_close", createdAt: nowIso() }]
        : st.credits,
    messages: [...st.messages, systemMessage(tripId, `${nicknameOf(st, ME)} 退出了行程`)],
  }));
  return { ok: true };
}

const TRANSITIONS: Record<string, { from: TripStatus[]; to: TripStatus; text: string }> = {
  close: { from: ["recruiting"], to: "closed", text: "主揪已停止招募" },
  depart: { from: ["closed"], to: "departed", text: "主揪已標記出發，一路順風！" },
  cancel: { from: ["recruiting", "closed"], to: "cancelled", text: "主揪已取消行程" },
};

export function setTripStatus(tripId: string, action: "close" | "depart" | "cancel"): Result {
  const s = getSnapshot();
  const trip = s.trips.find((t) => t.id === tripId);
  const rule = TRANSITIONS[action];
  if (!trip) return { ok: false, reason: "找不到這個行程" };
  if (trip.hostId !== ME) return { ok: false, reason: "只有主揪可以操作" };
  if (!rule.from.includes(trip.status)) return { ok: false, reason: "目前狀態不能這樣操作" };
  update((st) => ({
    ...st,
    trips: st.trips.map((t) => (t.id === tripId ? { ...t, status: rule.to } : t)),
    messages: [...st.messages, systemMessage(tripId, rule.text)],
  }));
  return { ok: true };
}

export function completeTrip(tripId: string, noShowIds: string[]): Result {
  const s = getSnapshot();
  const trip = s.trips.find((t) => t.id === tripId);
  if (!trip) return { ok: false, reason: "找不到這個行程" };
  if (trip.hostId !== ME) return { ok: false, reason: "只有主揪可以操作" };
  if (trip.status !== "departed") return { ok: false, reason: "要先標記出發，才能標記完成" };
  update((st) => ({
    ...st,
    trips: st.trips.map((t) => (t.id === tripId ? { ...t, status: "completed" } : t)),
    members: st.members.map((m) =>
      m.tripId === tripId && m.status === "joined"
        ? { ...m, status: noShowIds.includes(m.userId) ? "no_show" : "completed" }
        : m,
    ),
    credits: [
      ...st.credits,
      ...noShowIds.map((userId) => ({ id: uid("c"), userId, tripId, type: "no_show" as const, createdAt: nowIso() })),
    ],
    messages: [...st.messages, systemMessage(tripId, "行程已完成，記得互評喔")],
  }));
  return { ok: true };
}

export function sendMessage(tripId: string, content: string) {
  const text = content.trim();
  if (!text) return;
  update((st) => ({
    ...st,
    messages: [...st.messages, { id: uid("m"), tripId, senderId: ME, content: text, createdAt: nowIso() }],
  }));
}

export function submitRating(tripId: string, rateeId: string, score: number, reason: string | null): Result {
  const s = getSnapshot();
  const trip = s.trips.find((t) => t.id === tripId);
  if (!trip || trip.status !== "completed") return { ok: false, reason: "行程完成後才能互評" };
  if (!reviewTargets(s, tripId).some((m) => m.userId === rateeId)) return { ok: false, reason: "只能評同一團的人" };
  if (s.ratings.some((r) => r.tripId === tripId && r.raterId === ME && r.rateeId === rateeId))
    return { ok: false, reason: "已經評過這位同行者" };
  if (score < 1 || score > 5) return { ok: false, reason: "請選擇 1–5 分" };
  if (score < 2 && !reason) return { ok: false, reason: "低於 2 分需選擇原因" };
  update((st) => ({
    ...st,
    ratings: [
      ...st.ratings,
      { id: uid("r"), tripId, raterId: ME, rateeId, score, reason: score < 2 ? reason : null, createdAt: nowIso() },
    ],
  }));
  return { ok: true };
}

export function submitReport(tripId: string, reportedId: string | null, category: string, description: string): Result {
  if (!category) return { ok: false, reason: "請選擇回報類別" };
  if (!description.trim()) return { ok: false, reason: "請簡單說明發生什麼事" };
  update((st) => ({
    ...st,
    reports: [
      ...st.reports,
      {
        id: uid("rp"),
        tripId,
        reporterId: ME,
        reportedId,
        category,
        description: description.trim(),
        status: "pending",
        decision: null,
        resolvedAt: null,
        createdAt: nowIso(),
      },
    ],
  }));
  return { ok: true };
}

export function resolveReport(reportId: string, decision: string): Result {
  if (!decision.trim()) return { ok: false, reason: "請填寫處理決定" };
  update((st) => ({
    ...st,
    reports: st.reports.map((r) =>
      r.id === reportId ? { ...r, status: "resolved", decision: decision.trim(), resolvedAt: nowIso() } : r,
    ),
  }));
  return { ok: true };
}

export type { Trip };

/** 把真實登入者（Supabase 的 profile）放進假資料，讓其餘尚未接後端的頁面可以運作 */
export function syncMe(p: { email: string; nickname: string; gender: Gender; termsAcceptedAt: string; isAdmin: boolean }) {
  update((s) => ({
    ...s,
    loggedIn: true,
    profiles: [...s.profiles.filter((x) => x.id !== ME), { id: ME, ...p }],
  }));
}
