"use client";

import { getSupabase } from "@/lib/supabase/client";
import { getMyProfile } from "./auth";
import type { RatingSummary, Result } from "./types";

type SummaryRow = { user_id: string; avg_score: number | null; rating_count: number };

/** 只取得摘要，不查詢單筆評分；不存在的使用者不回傳。 */
export async function getRatingSummaries(userIds: string[]): Promise<Result<{ summaries: RatingSummary[] }>> {
  const db = getSupabase();
  const auth = await getMyProfile();
  if (!auth.ok) return auth;
  if (!db || !auth.profile) return { ok: false, reason: "請先登入" };
  const ids = [...new Set(userIds)];
  if (!ids.length) return { ok: true, summaries: [] };
  const { data: raw, error } = await db.rpc("get_rating_summaries", { user_ids: ids });
  const data = raw as SummaryRow[] | null;
  if (error || !data) return { ok: false, reason: "讀取平均評分失敗，請稍後再試" };
  return {
    ok: true,
    summaries: data.map((row) => ({
      userId: row.user_id,
      avgScore: row.avg_score === null ? null : Number(row.avg_score),
      ratingCount: Number(row.rating_count),
    })),
  };
}
