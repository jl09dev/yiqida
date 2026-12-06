"use client";

/** 找團與開團（擁有者：B）。所有寫入由 B 的資料庫函式執行。 */

import { dayDiff } from "@/lib/format";
import { getSupabase } from "@/lib/supabase/client";
import { emitDataChanged } from "./hooks";
import type { MemberView, NewTripInput, Result, TripFilters, TripView } from "./types";

const NOT_CONFIGURED = "尚未設定 Supabase 金鑰，請檢查 .env.local";
const READ_FAILED = "讀取行程失敗，請稍後再試";
/** 算進人數與成員列表的狀態；申請中、被拒絕、已退出都不算 */
const IN_TRIP: MemberView["status"][] = ["joined", "completed", "no_show"];

interface TripRow {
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
}

interface MemberRow {
  trip_id: string;
  user_id: string;
  role: MemberView["role"];
  status: MemberView["status"];
}

interface NameRow {
  id: string;
  nickname: string | null;
}

interface GenderMatchRow {
  trip_id: string;
  meets_gender_pref: boolean;
}

interface RpcResponse {
  ok?: boolean;
  id?: string;
  reason?: string;
}

function explain(error: { code?: string; message?: string }) {
  if (error.code === "42501" || error.message?.includes("not_authenticated")) return "請先登入再操作";
  // PGRST202：找不到資料庫函式，通常是 dev 專案還沒套用新的 migration。
  if (error.code === "PGRST202" || /create_trip|join_trip|approve_member|reject_member|withdraw_application/.test(error.message ?? "")) return "資料庫尚未套用最新 migration，請先執行 B 的 migration";
  return error.message?.match(/名額已滿|已停止招募|出發時間已過|限同性別|不能加入自己建立的團|行程不存在|無法開團|請先完成初次設定/)?.[0] ?? "操作失敗，請稍後再試";
}

async function currentUser() {
  const supabase = getSupabase();
  if (!supabase) return { supabase: null, userId: null };
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { supabase, userId: null };
  return { supabase, userId: data.user.id };
}

async function loadTripViews(rows: TripRow[]): Promise<Result<{ trips: TripView[] }>> {
  if (rows.length === 0) return { ok: true, trips: [] };
  const { supabase, userId } = await currentUser();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  if (!userId) return { ok: false, reason: "請先登入再查看行程" };

  const tripIds = rows.map((trip) => trip.id);
  const { data: memberData, error: memberError } = await supabase
    .from("trip_members")
    .select("trip_id,user_id,role,status")
    .in("trip_id", tripIds);
  if (memberError) return { ok: false, reason: READ_FAILED };
  const allMembers = (memberData ?? []) as MemberRow[];
  // 我的紀錄要包含已退出、申請中與被拒絕；成員列表與人數只算真正在團內的人。
  const myRows = new Map(allMembers.filter((member) => member.user_id === userId).map((member) => [member.trip_id, member]));
  const members = allMembers.filter((member) => IN_TRIP.includes(member.status));
  const userIds = [...new Set([...rows.map((trip) => trip.host_id), ...members.map((member) => member.user_id)])];
  const { data: nameData, error: nameError } = await supabase.from("profile_names").select("id,nickname").in("id", userIds);
  if (nameError) return { ok: false, reason: READ_FAILED };
  const { data: genderData, error: genderError } = await supabase.rpc("trip_gender_matches", { p_trip_ids: tripIds });
  if (genderError) return { ok: false, reason: READ_FAILED };
  const names = new Map(((nameData ?? []) as NameRow[]).map((profile) => [profile.id, profile.nickname || "（未設定）"]));
  const genderMatches = new Map(((genderData ?? []) as GenderMatchRow[]).map((match) => [match.trip_id, match.meets_gender_pref]));
  const membersByTrip = new Map<string, MemberView[]>();
  for (const member of members) {
    const tripMembers = membersByTrip.get(member.trip_id) ?? [];
    tripMembers.push({
      userId: member.user_id,
      nickname: names.get(member.user_id) ?? "（未設定）",
      role: member.role,
      status: member.status,
      isMe: member.user_id === userId,
    });
    membersByTrip.set(member.trip_id, tripMembers);
  }

  return {
    ok: true,
    trips: rows.map((row) => {
      const tripMembers = membersByTrip.get(row.id) ?? [];
      const mine = myRows.get(row.id);
      const host = tripMembers.find((member) => member.role === "host");
      return {
        id: row.id,
        pickup: row.pickup,
        destination: row.destination,
        destCoord: [row.dest_lat, row.dest_lng] as [number, number],
        departAt: row.depart_at,
        maxMembers: row.max_members,
        genderPref: row.gender_pref,
        note: row.note,
        status: row.status,
        createdAt: row.created_at,
        host: { id: row.host_id, nickname: names.get(row.host_id) ?? host?.nickname ?? "（未設定）" },
        memberCount: tripMembers.length,
        members: tripMembers,
        myRole: mine?.role ?? null,
        myStatus: mine?.status ?? null,
        // 資料庫只回傳條件是否符合，不暴露其他人的性別。
        meetsGenderPref: genderMatches.get(row.id) ?? false,
      };
    }),
  };
}

/** 招募中、尚未出發的團，依出發時間排序；日期使用使用者所在時區計算。 */
export async function listOpenTrips(filters: TripFilters = {}): Promise<Result<{ trips: TripView[] }>> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  const now = Date.now();
  let query = supabase.from("trips").select("*").eq("status", "recruiting").gt("depart_at", new Date(now).toISOString());
  if (filters.pickup && filters.pickup !== "all") query = query.eq("pickup", filters.pickup);
  const { data, error } = await query.order("depart_at", { ascending: true });
  if (error) return { ok: false, reason: READ_FAILED };
  const keyword = filters.destination?.trim() ?? "";
  const rows = ((data ?? []) as TripRow[]).filter((trip) => {
    if (filters.day !== undefined && filters.day !== "all" && dayDiff(trip.depart_at, now) !== filters.day) return false;
    return !keyword || trip.destination.includes(keyword);
  });
  return loadTripViews(rows);
}

/** 單一行程；看不到或不存在時 trip 為 null。 */
export async function getTrip(id: string): Promise<Result<{ trip: TripView | null }>> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  const { data, error } = await supabase.from("trips").select("*").eq("id", id).maybeSingle();
  // 22P02：網址的 id 不是有效的 uuid，視為找不到行程。
  if (error?.code === "22P02") return { ok: true, trip: null };
  if (error) return { ok: false, reason: READ_FAILED };
  if (!data) return { ok: true, trip: null };
  const result = await loadTripViews([data as TripRow]);
  return result.ok ? { ok: true, trip: result.trips[0] ?? null } : result;
}

/** 申請中的人，先申請的在前（給主揪審核用）。 */
export async function listApplicants(tripId: string): Promise<Result<{ applicants: MemberView[] }>> {
  const { supabase, userId } = await currentUser();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  if (!userId) return { ok: false, reason: "請先登入再查看申請" };
  const { data, error } = await supabase
    .from("trip_members")
    .select("trip_id,user_id,role,status")
    .eq("trip_id", tripId)
    .eq("status", "pending")
    .order("joined_at", { ascending: true });
  if (error) return { ok: false, reason: READ_FAILED };
  const rows = (data ?? []) as MemberRow[];
  if (rows.length === 0) return { ok: true, applicants: [] };
  const { data: nameData, error: nameError } = await supabase
    .from("profile_names")
    .select("id,nickname")
    .in("id", rows.map((row) => row.user_id));
  if (nameError) return { ok: false, reason: READ_FAILED };
  const names = new Map(((nameData ?? []) as NameRow[]).map((profile) => [profile.id, profile.nickname || "（未設定）"]));
  return {
    ok: true,
    applicants: rows.map((row) => ({
      userId: row.user_id,
      nickname: names.get(row.user_id) ?? "（未設定）",
      role: row.role,
      status: row.status,
      isMe: row.user_id === userId,
    })),
  };
}

/** 行程的成員（已加入、已完成、未到場，含主揪）。 */
export async function getTripMembers(id: string): Promise<Result<{ members: MemberView[] }>> {
  const result = await getTrip(id);
  return result.ok ? { ok: true, members: result.trip?.members ?? [] } : result;
}

/** 開團，成功回傳新行程 id；規則由資料庫 create_trip 再檢查。 */
export async function createTrip(input: NewTripInput): Promise<Result<{ id: string }>> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  if (!input.destination.trim()) return { ok: false, reason: "請輸入目的地" };
  if (!input.destCoord) return { ok: false, reason: "請在地圖上設定下車位置" };
  if (!Number.isFinite(new Date(input.departAt).getTime())) return { ok: false, reason: "請選擇有效的出發時間" };
  try {
    const { data, error } = await supabase.rpc("create_trip", {
      p_pickup: input.pickup,
      p_destination: input.destination.trim(),
      p_dest_lat: input.destCoord[0],
      p_dest_lng: input.destCoord[1],
      p_depart_at: new Date(input.departAt).toISOString(),
      p_max_members: input.maxMembers,
      p_gender_pref: input.genderPref,
      p_note: input.note.trim(),
    });
    if (error) return { ok: false, reason: explain(error) };
    const result = data as RpcResponse | null;
    if (!result?.ok || !result.id) return { ok: false, reason: result?.reason ?? "開團失敗，請稍後再試" };
    emitDataChanged();
    return { ok: true, id: result.id };
  } catch {
    return { ok: false, reason: "連線失敗，請檢查網路後再試" };
  }
}

async function runAction(name: string, args: Record<string, string>, fallback: string): Promise<Result> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  try {
    const { data, error } = await supabase.rpc(name, args);
    if (error) return { ok: false, reason: explain(error) };
    const result = data as RpcResponse | null;
    // 失敗也重新讀取：畫面資料可能已過時（例如剛好滿團、申請已被處理）。
    emitDataChanged();
    return result?.ok ? { ok: true } : { ok: false, reason: result?.reason ?? fallback };
  } catch {
    return { ok: false, reason: "連線失敗，請檢查網路後再試" };
  }
}

let subscriptionSequence = 0;

/**
 * 訂閱單一行程的變動（行程狀態、成員加入／申請／退出），有變動就重新讀取畫面。回傳取消訂閱的函式。
 * 只收得到 RLS 允許目前登入者看的資料；filter 只是減少事件，不是權限。
 * 不訂閱 DELETE（無法套用相同的逐列 RLS）。需要 A 的 migration 把 trips、trip_members 加入 supabase_realtime。
 */
export function subscribeTripChanges(tripId: string): () => void {
  const supabase = getSupabase();
  if (!supabase) return () => {};

  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let channel: ReturnType<typeof supabase.channel> | null = null;
  // 一個動作常會連續觸發幾個事件（例如同意＝成員更新＋系統訊息），合併成一次重新讀取。
  const refresh = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (!stopped) emitDataChanged();
    }, 300);
  };

  // 先確認登入，讓即時連線帶著登入者身分，才會套用正確的 RLS。
  void supabase.auth.getUser().then(({ data }) => {
    if (stopped || !data.user) return;
    const memberFilter = { schema: "public", table: "trip_members", filter: `trip_id=eq.${tripId}` } as const;
    channel = supabase
      .channel(`trip-details:${tripId}:${++subscriptionSequence}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trips", filter: `id=eq.${tripId}` }, refresh)
      .on("postgres_changes", { event: "INSERT", ...memberFilter }, refresh)
      .on("postgres_changes", { event: "UPDATE", ...memberFilter }, refresh)
      .subscribe((status) => {
        // 連上（含斷線後重連）時補讀一次，補回這段期間的變動。
        // 連線失敗時不重新讀取：Supabase 會自動重試，每次失敗都讀會一直重複讀資料。
        if (status === "SUBSCRIBED") refresh();
      });
  });

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (channel) void supabase.removeChannel(channel);
  };
}

/** 申請加團（成為 pending，不佔名額）。資料庫鎖定行程列並檢查條件。 */
export function joinTrip(id: string): Promise<Result> {
  return runAction("join_trip", { p_trip_id: id }, "申請失敗，請稍後再試");
}

/** 申請者撤回自己的申請（pending → left）。 */
export function withdrawApplication(id: string): Promise<Result> {
  return runAction("withdraw_application", { p_trip_id: id }, "撤回失敗，請稍後再試");
}

/** 主揪同意申請；名額在此時才檢查。 */
export function approveMember(tripId: string, userId: string): Promise<Result> {
  return runAction("approve_member", { p_trip_id: tripId, p_user_id: userId }, "同意失敗，請稍後再試");
}

/** 主揪拒絕申請；被拒絕的人不能再申請同一團。 */
export function rejectMember(tripId: string, userId: string): Promise<Result> {
  return runAction("reject_member", { p_trip_id: tripId, p_user_id: userId }, "拒絕失敗，請稍後再試");
}

const SAME_TIME_MS = 60 * 60 * 1000;

/**
 * 我在同時段（出發時間相差 60 分鐘內）還有幾筆其他團的申請，給申請按鈕下方的提示用。
 * 只是提示；真正的同時段限制在資料庫的 approve_member、create_trip。
 */
export async function countSameTimeApplications(trip: Pick<TripView, "id" | "departAt">): Promise<Result<{ count: number }>> {
  const { supabase, userId } = await currentUser();
  if (!supabase || !userId) return { ok: true, count: 0 };
  const { data: rows, error } = await supabase
    .from("trip_members")
    .select("trip_id")
    .eq("user_id", userId)
    .eq("status", "pending")
    .neq("trip_id", trip.id);
  if (error) return { ok: false, reason: READ_FAILED };
  const ids = (rows as { trip_id: string }[]).map((r) => r.trip_id);
  if (ids.length === 0) return { ok: true, count: 0 };
  const at = Date.parse(trip.departAt);
  const { data: trips, error: tripError } = await supabase
    .from("trips")
    .select("id")
    .in("id", ids)
    .in("status", ["recruiting", "closed", "departed"])
    .gte("depart_at", new Date(at - SAME_TIME_MS).toISOString())
    .lte("depart_at", new Date(at + SAME_TIME_MS).toISOString());
  if (tripError) return { ok: false, reason: READ_FAILED };
  return { ok: true, count: trips.length };
}
