"use client";

/**
 * 互評、回報、我的行程（擁有者：D）。
 * 目前內容呼叫假資料；D 要把每個函式改成 Supabase，函式名稱、參數、回傳格式不要改。
 * 寫入成功後記得呼叫 emitDataChanged()，畫面才會更新。
 */

import * as demo from "@/lib/store";
import { ME } from "@/mock/data";
import { emitDataChanged } from "./hooks";
import { snapshot, toTripView } from "./mock-views";
import type { MyReport, Result, ReviewTarget, TripView } from "./types";

/** 我參加過的所有行程（含已退出），新的在前；myStatus 可分辨進行中或歷史 */
export async function listMyTrips(): Promise<Result<{ trips: TripView[] }>> {
  const s = snapshot();
  const trips = s.trips
    .filter((t) => demo.myMembership(s, t.id))
    .sort((a, b) => b.departAt.localeCompare(a.departAt))
    .map((t) => toTripView(s, t));
  return { ok: true, trips };
}

/** 已完成、但還有同行者沒評的行程 */
export async function pendingReviewTrips(): Promise<Result<{ trips: TripView[] }>> {
  const s = snapshot();
  return { ok: true, trips: demo.pendingReviewTrips(s).map((t) => toTripView(s, t)) };
}

/** 這趟可以評分的同行者（不含自己），附上我已給的評分 */
export async function reviewTargets(tripId: string): Promise<Result<{ targets: ReviewTarget[] }>> {
  const s = snapshot();
  const targets = demo.reviewTargets(s, tripId).map((m) => {
    const r = s.ratings.find((x) => x.tripId === tripId && x.raterId === ME && x.rateeId === m.userId);
    return {
      userId: m.userId,
      nickname: demo.nicknameOf(s, m.userId),
      role: m.role,
      status: m.status,
      myRating: r ? { score: r.score, reason: r.reason } : null,
    };
  });
  return { ok: true, targets };
}

/** 評分 1–5；低於 2 分必須有原因 */
export async function submitRating(tripId: string, rateeId: string, score: number, reason: string | null): Promise<Result> {
  const r = demo.submitRating(tripId, rateeId, score, reason);
  if (!r.ok) return r;
  emitDataChanged();
  return { ok: true };
}

/** 問題回報；reportedId 為 null 代表針對整趟行程 */
export async function submitReport(tripId: string, reportedId: string | null, category: string, description: string): Promise<Result> {
  const r = demo.submitReport(tripId, reportedId, category, description);
  if (!r.ok) return r;
  emitDataChanged();
  return { ok: true };
}

/** 我在這趟送出的回報與處理結果 */
export async function listMyReports(tripId: string): Promise<Result<{ reports: MyReport[] }>> {
  const reports = snapshot()
    .reports.filter((r) => r.tripId === tripId && r.reporterId === ME)
    .map((r) => ({ id: r.id, category: r.category, status: r.status, decision: r.decision }));
  return { ok: true, reports };
}
