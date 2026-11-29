"use client";

/**
 * 管理後台（擁有者：D）。
 * 目前內容呼叫假資料；D 要把每個函式改成 Supabase，函式名稱、參數、回傳格式不要改。
 * 權限由資料庫 RLS 與函式檢查，不靠畫面是否顯示。
 */

import * as demo from "@/lib/store";
import { emitDataChanged } from "./hooks";
import { snapshot } from "./mock-views";
import type { BasicStats, ReportView, Result } from "./types";

/** 所有回報，新的在前 */
export async function listReports(): Promise<Result<{ reports: ReportView[] }>> {
  const s = snapshot();
  const reports = [...s.reports]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r): ReportView => {
      const trip = s.trips.find((t) => t.id === r.tripId);
      const credits = r.reportedId ? s.credits.filter((c) => c.userId === r.reportedId) : null;
      return {
        id: r.id,
        category: r.category,
        description: r.description,
        status: r.status,
        decision: r.decision,
        resolvedAt: r.resolvedAt,
        createdAt: r.createdAt,
        reporter: { id: r.reporterId, nickname: demo.nicknameOf(s, r.reporterId) },
        reported: r.reportedId ? { id: r.reportedId, nickname: demo.nicknameOf(s, r.reportedId) } : null,
        trip: trip ? { id: trip.id, departAt: trip.departAt, pickup: trip.pickup, destination: trip.destination } : null,
        reportedCredits: credits
          ? { noShow: credits.filter((c) => c.type === "no_show").length, leftAfterClose: credits.filter((c) => c.type === "left_after_close").length }
          : null,
      };
    });
  return { ok: true, reports };
}

/** 記錄處理決定並標記為已處理 */
export async function resolveReport(reportId: string, decision: string): Promise<Result> {
  const r = demo.resolveReport(reportId, decision);
  if (!r.ok) return r;
  emitDataChanged();
  return { ok: true };
}

/** 試辦指標（正式版用資料庫查詢） */
export async function basicStats(): Promise<Result<{ stats: BasicStats }>> {
  const s = snapshot();
  const tripCount = s.trips.length;
  const formed = s.trips.filter((t) => demo.activeMembers(s, t.id).length >= 2).length;
  const completedCount = s.trips.filter((t) => t.status === "completed").length;
  const users = new Set(s.members.map((m) => m.userId));
  const returningUsers = [...users].filter((u) => {
    const rows = s.members.filter((m) => m.userId === u && m.status !== "left");
    return rows.some((m) => m.status === "completed") && rows.length >= 2;
  }).length;
  return { ok: true, stats: { tripCount, formedRate: tripCount ? formed / tripCount : 0, completedCount, returningUsers } };
}
