"use client";

/**
 * 找團與開團（擁有者：B）。
 * 目前內容呼叫假資料；B 要把每個函式改成 Supabase，函式名稱、參數、回傳格式不要改。
 * 寫入成功後記得呼叫 emitDataChanged()，畫面才會更新。
 */

import * as demo from "@/lib/store";
import { dayDiff } from "@/lib/format";
import { emitDataChanged } from "./hooks";
import { memberViews, snapshot, toTripView } from "./mock-views";
import type { MemberView, NewTripInput, Result, TripFilters, TripView } from "./types";

/** 招募中、尚未出發的團，依出發時間排序 */
export async function listOpenTrips(filters: TripFilters = {}): Promise<Result<{ trips: TripView[] }>> {
  const s = snapshot();
  const now = Date.now();
  const keyword = filters.destination?.trim() ?? "";
  const trips = s.trips
    .filter((t) => t.status === "recruiting" && new Date(t.departAt).getTime() > now)
    .filter((t) => filters.day === undefined || filters.day === "all" || dayDiff(t.departAt, now) === filters.day)
    .filter((t) => !filters.pickup || filters.pickup === "all" || t.pickup === filters.pickup)
    .filter((t) => !keyword || t.destination.includes(keyword))
    .sort((a, b) => a.departAt.localeCompare(b.departAt))
    .map((t) => toTripView(s, t));
  return { ok: true, trips };
}

/** 單一行程；看不到或不存在時 trip 為 null */
export async function getTrip(id: string): Promise<Result<{ trip: TripView | null }>> {
  const s = snapshot();
  const t = s.trips.find((x) => x.id === id);
  return { ok: true, trip: t ? toTripView(s, t) : null };
}

/** 行程的成員（未退出，含主揪） */
export async function getTripMembers(id: string): Promise<Result<{ members: MemberView[] }>> {
  return { ok: true, members: memberViews(snapshot(), id) };
}

/** 開團，成功回傳新行程 id。正式版由資料庫函式 create_trip 檢查並建立 */
export async function createTrip(input: NewTripInput): Promise<Result<{ id: string }>> {
  const r = demo.createTrip(input);
  if (!r.ok) return r;
  emitDataChanged();
  return { ok: true, id: r.id ?? "" };
}

/** 加團。正式版呼叫資料庫函式 join_trip（鎖定行程列並檢查狀態、時間、容量、性別、重複） */
export async function joinTrip(id: string): Promise<Result> {
  const r = demo.joinTrip(id);
  if (!r.ok) return r;
  emitDataChanged();
  return { ok: true };
}
