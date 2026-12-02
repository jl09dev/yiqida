"use client";

import { getSupabase } from "@/lib/supabase/client";
import type { MemberRole, MemberStatus, Result, TripRoutePoint, TripStatus } from "./types";

type RouteRow = { id: string | number; trip_id: string; latitude: number; longitude: number; recorded_at: string };

type RideTrip = { status: TripStatus; myStatus: MemberStatus; myRole: MemberRole };

export async function getRideTrip(tripId: string): Promise<Result<{ trip: RideTrip | null }>> {
  const db = getSupabase();
  if (!db) return { ok: false, reason: "尚未設定 Supabase" };
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { ok: false, reason: "請先登入" };
  const { data, error } = await db.from("trip_members")
    .select("role,status,trips!inner(status)").eq("trip_id", tripId).eq("user_id", user.id)
    .maybeSingle<{ role: MemberRole; status: MemberStatus; trips: { status: TripStatus } }>();
  if (error?.code === "22P02") return { ok: true, trip: null };
  if (error) return { ok: false, reason: "讀取行程失敗，請稍後再試" };
  return { ok: true, trip: data ? { status: data.trips.status, myStatus: data.status, myRole: data.role } : null };
}

export async function listRoutePoints(tripId: string): Promise<Result<{ points: TripRoutePoint[] }>> {
  const db = getSupabase();
  if (!db) return { ok: false, reason: "尚未設定 Supabase" };
  const points: TripRoutePoint[] = [];
  // 逐頁讀取，避免長行程超過 API 的單次筆數上限。
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db.from("trip_route_points")
      .select("id,trip_id,latitude,longitude,recorded_at").eq("trip_id", tripId)
      .order("id").range(offset, offset + 499).returns<RouteRow[]>();
    if (error) return { ok: false, reason: "讀取路線失敗" };
    points.push(...data.map((row) => ({
      id: String(row.id), tripId: row.trip_id, latitude: row.latitude,
      longitude: row.longitude, recordedAt: row.recorded_at,
    })));
    if (data.length < 500) return { ok: true, points };
  }
}

export function subscribeRoute(tripId: string, refresh: () => void) {
  const db = getSupabase();
  if (!db) return () => {};
  const channel = db.channel(`ride:${tripId}:${crypto.randomUUID()}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "trip_route_points", filter: `trip_id=eq.${tripId}` }, refresh)
    .subscribe((status) => { if (status === "SUBSCRIBED") refresh(); });
  return () => { void db.removeChannel(channel); };
}

export async function recordRoutePoint(tripId: string, lat: number, lng: number): Promise<Result> {
  const db = getSupabase();
  if (!db) return { ok: false, reason: "尚未設定 Supabase" };
  const { data, error } = await db.rpc("record_route_point", { trip_id: tripId, lat, lng, consent: true });
  return error ? { ok: false, reason: "分享位置失敗，請稍後再試" } : data as Result;
}
