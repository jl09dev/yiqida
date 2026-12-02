"use client";

import { getSupabase } from "@/lib/supabase/client";
import { getMyProfile } from "./auth";
import { emitDataChanged } from "./hooks";
import type { MemberView, MyReport, Result, ReviewTarget, TripView } from "./types";

type MembershipRow = {
  trip_id: string;
  user_id: string;
  role: MemberView["role"];
  status: MemberView["status"];
};

type TripRow = {
  id: string;
  host_id: string;
  pickup: TripView["pickup"];
  destination: string;
  dest_lat: number;
  dest_lng: number;
  depart_at: string;
  max_members: number;
  gender_pref: TripView["genderPref"];
  note: string;
  status: TripView["status"];
  created_at: string;
};

const tripColumns = "id,host_id,pickup,destination,dest_lat,dest_lng,depart_at,max_members,gender_pref,note,status,created_at";
const memberColumns = "trip_id,user_id,role,status";
const signInRequired = { ok: false, reason: "請先登入" } as const;

export async function listMyTrips(): Promise<Result<{ trips: TripView[] }>> {
  const db = getSupabase();
  const auth = await getMyProfile();
  if (!auth.ok) return auth;
  if (!db || !auth.profile) return signInRequired;
  const me = auth.profile;
  const mine = await db.from("trip_members").select(memberColumns)
    .eq("user_id", me.id).returns<MembershipRow[]>();
  if (mine.error) return { ok: false, reason: "讀取行程成員失敗" };
  if (!mine.data.length) return { ok: true, trips: [] };

  const tripIds = mine.data.map((row) => row.trip_id);
  const [trips, members] = await Promise.all([
    db.from("trips").select(tripColumns).in("id", tripIds).order("depart_at", { ascending: false }).returns<TripRow[]>(),
    db.from("trip_members").select(memberColumns).in("trip_id", tripIds).in("status", ["joined", "completed", "no_show"]).returns<MembershipRow[]>(),
  ]);
  if (trips.error || members.error) return { ok: false, reason: "讀取我的行程失敗" };

  const ids = [...new Set([...trips.data.map((row) => row.host_id), ...members.data.map((row) => row.user_id)])];
  const names = ids.length ? await db.from("profile_names").select("id,nickname").in("id", ids) : null;
  if (names?.error) return { ok: false, reason: "讀取同行者暱稱失敗" };
  const nickname = new Map<string, string>(names?.data?.map((row) => [row.id, row.nickname || "（未設定）"]));
  return {
    ok: true,
    trips: trips.data.map((trip): TripView => {
      const membership = mine.data.find((row) => row.trip_id === trip.id);
      const group = members.data.filter((row) => row.trip_id === trip.id);
      return {
        id: trip.id,
        pickup: trip.pickup,
        destination: trip.destination,
        destCoord: [trip.dest_lat, trip.dest_lng],
        departAt: trip.depart_at,
        maxMembers: trip.max_members,
        genderPref: trip.gender_pref,
        note: trip.note,
        status: trip.status,
        createdAt: trip.created_at,
        host: { id: trip.host_id, nickname: nickname.get(trip.host_id) ?? "（未設定）" },
        memberCount: group.length,
        members: group.map((row) => ({
          userId: row.user_id,
          nickname: nickname.get(row.user_id) ?? "（未設定）",
          role: row.role,
          status: row.status,
          isMe: row.user_id === me.id,
        })),
        myRole: membership?.role ?? null,
        myStatus: membership?.status ?? null,
        meetsGenderPref: trip.gender_pref === "any" || membership?.status !== "left",
      };
    }),
  };
}

export function isReviewTarget(member: MemberView): boolean {
  return !member.isMe && (member.status === "completed" || member.status === "no_show");
}

function canRateTrip(trip: TripView) {
  return trip.myStatus === "joined" || trip.myStatus === "completed";
}

export async function pendingReviewTrips(): Promise<Result<{ trips: TripView[] }>> {
  const mine = await listMyTrips();
  if (!mine.ok) return mine;
  const completed = mine.trips.filter((trip) => trip.status === "completed" && canRateTrip(trip));
  if (!completed.length) return { ok: true, trips: [] };

  const db = getSupabase();
  const { userId } = completed[0].members.find((member) => member.isMe) ?? {};
  if (!db || !userId) return signInRequired;
  const { data, error } = await db.from("ratings").select("trip_id,ratee_id")
    .eq("rater_id", userId).in("trip_id", completed.map((trip) => trip.id));
  if (error) return { ok: false, reason: "讀取待互評行程失敗" };
  const rated = new Set(data.map((row) => `${row.trip_id}:${row.ratee_id}`));
  return {
    ok: true,
    trips: completed.filter((trip) =>
      trip.members.some((member) => isReviewTarget(member) && !rated.has(`${trip.id}:${member.userId}`))),
  };
}

export async function reviewTargets(tripId: string): Promise<Result<{ targets: ReviewTarget[] }>> {
  const mine = await listMyTrips();
  if (!mine.ok) return mine;
  const trip = mine.trips.find((row) => row.id === tripId);
  if (!trip || trip.status !== "completed" || !canRateTrip(trip)) return { ok: true, targets: [] };
  const userId = trip.members.find((member) => member.isMe)?.userId;
  const db = getSupabase();
  if (!db || !userId) return signInRequired;
  const { data, error } = await db.from("ratings").select("ratee_id,score,reason")
    .eq("trip_id", tripId).eq("rater_id", userId);
  if (error) return { ok: false, reason: "讀取評分失敗" };
  const ratings = new Map(data.map((row) => [row.ratee_id, { score: row.score, reason: row.reason }]));
  return {
    ok: true,
    targets: trip.members.filter(isReviewTarget).map((member) => ({
      userId: member.userId,
      nickname: member.nickname,
      role: member.role,
      status: member.status,
      myRating: ratings.get(member.userId) ?? null,
    })),
  };
}

async function writeReview(name: "submit_rating" | "submit_report", params: Record<string, string | number | null>): Promise<Result> {
  const db = getSupabase();
  if (!db) return signInRequired;
  const { data: raw, error } = await db.rpc(name, params);
  const data = raw as Result | null;
  if (error || !data) return { ok: false, reason: "送出失敗，請稍後再試" };
  if (data.ok) emitDataChanged();
  return data;
}

export async function submitRating(tripId: string, rateeId: string, score: number, reason: string | null): Promise<Result> {
  return writeReview("submit_rating", { p_trip_id: tripId, p_ratee_id: rateeId, p_score: score, p_reason: reason });
}

export async function submitReport(tripId: string, reportedId: string | null, category: string, description: string): Promise<Result> {
  return writeReview("submit_report", {
    p_trip_id: tripId, p_reported_id: reportedId, p_category: category, p_description: description.trim(),
  });
}

export async function listMyReports(tripId: string): Promise<Result<{ reports: MyReport[] }>> {
  const db = getSupabase();
  const auth = await getMyProfile();
  if (!auth.ok) return auth;
  if (!db || !auth.profile) return signInRequired;
  const { data, error } = await db.from("reports").select("id,category,status")
    .eq("reporter_id", auth.profile.id).eq("trip_id", tripId).order("created_at", { ascending: false })
    .returns<Omit<MyReport, "decision">[]>();
  if (error) return { ok: false, reason: "讀取我的回報失敗" };
  return { ok: true, reports: data.map((row) => ({ ...row, decision: null })) };
}
