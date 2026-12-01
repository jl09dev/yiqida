"use client";

import { getSupabase } from "@/lib/supabase/client";
import { emitDataChanged } from "./hooks";
import type { BasicStats, CreditType, ReportView, Result } from "./types";

type ReportRow = {
  id: string;
  trip_id: string;
  reporter_id: string;
  reported_id: string | null;
  category: string;
  description: string;
  status: ReportView["status"];
  decision: string | null;
  resolved_at: string | null;
  created_at: string;
};

export async function listReports(): Promise<Result<{ reports: ReportView[] }>> {
  const db = getSupabase();
  if (!db) return { ok: false, reason: "尚未設定 Supabase" };
  const { data: raw, error } = await db.rpc("admin_list_reports");
  if (error) return { ok: false, reason: error.code === "42501" ? "只有管理者可以查看回報" : "讀取回報失敗" };
  const data = raw as ReportRow[] | null;
  if (!data?.length) return { ok: true, reports: [] };

  const tripIds = [...new Set(data.map((row) => row.trip_id))];
  const reportedIds = [...new Set(data.flatMap((row) => row.reported_id ? [row.reported_id] : []))];
  const profileIds = [...new Set([...data.map((row) => row.reporter_id), ...reportedIds])];
  const [trips, profiles, credits] = await Promise.all([
    db.from("trips").select("id,depart_at,pickup,destination").in("id", tripIds),
    db.from("profile_names").select("id,nickname").in("id", profileIds),
    reportedIds.length
      ? db.from("credit_events").select("user_id,type").in("user_id", reportedIds)
        .returns<{ user_id: string; type: CreditType }[]>()
      : null,
  ]);
  if (trips.error || profiles.error || credits?.error) return { ok: false, reason: "讀取回報明細失敗" };

  const names = new Map<string, string>(profiles.data.map((row) => [row.id, row.nickname || "（未設定）"]));
  const people = (id: string) => ({ id, nickname: names.get(id) ?? "（未設定）" });
  return {
    ok: true,
    reports: data.map((row) => {
      const trip = trips.data.find((item) => item.id === row.trip_id);
      const history = credits?.data?.filter((event) => event.user_id === row.reported_id) ?? [];
      return {
        id: row.id,
        category: row.category,
        description: row.description,
        status: row.status,
        decision: row.decision,
        resolvedAt: row.resolved_at,
        createdAt: row.created_at,
        reporter: people(row.reporter_id),
        reported: row.reported_id ? people(row.reported_id) : null,
        trip: trip ? { id: trip.id, departAt: trip.depart_at, pickup: trip.pickup, destination: trip.destination } : null,
        reportedCredits: row.reported_id ? {
          noShow: history.filter((event) => event.type === "no_show").length,
          leftAfterClose: history.filter((event) => event.type === "left_after_close").length,
        } : null,
      };
    }),
  };
}

export async function resolveReport(reportId: string, decision: string): Promise<Result> {
  const db = getSupabase();
  if (!db) return { ok: false, reason: "尚未設定 Supabase" };
  const { data: raw, error } = await db.rpc("resolve_report", { p_report_id: reportId, p_decision: decision.trim() });
  const data = raw as Result | null;
  if (error || !data) return { ok: false, reason: "儲存處理決定失敗" };
  if (data.ok) emitDataChanged();
  return data;
}

export async function basicStats(): Promise<Result<{ stats: BasicStats }>> {
  const db = getSupabase();
  if (!db) return { ok: false, reason: "尚未設定 Supabase" };
  const { data: raw, error } = await db.rpc("admin_basic_stats");
  const data = raw as Result<{ stats: BasicStats }> | null;
  return error || !data ? { ok: false, reason: "讀取試辦統計失敗" } : data;
}
