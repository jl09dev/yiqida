"use client";

/**
 * 團內聊天與行程狀態（擁有者：C）。
 * 聊天訊息由 RLS 限定為團員可讀寫；狀態操作由資料庫函式檢查權限。
 */

import { getSupabase } from "@/lib/supabase/client";
import { emitDataChanged } from "./hooks";
import type { ArrivalMethod, MemberView, MessageView, Result, TripView } from "./types";

/** 聊天列表專用投影，不改動共用 TripView。 */
export type ChatSummary = Pick<TripView, "id" | "destination" | "departAt" | "status"> & {
  lastMessage: { content: string; createdAt: string } | null;
  updatedAt: string;
};

export async function listMyChats(): Promise<Result<{ chats: ChatSummary[] }>> {
  const db = getSupabase();
  if (!db) return { ok: false, reason: NOT_CONFIGURED };
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError || !user) return { ok: false, reason: "請先登入" };
  const { data, error } = await db.rpc("list_my_chats");
  if (error) return { ok: false, reason: error.code === "PGRST202" || error.code === "42883"
    ? "聊天列表服務尚未更新，請聯絡主揪或管理者" : "聊天列表讀取失敗，請稍後重試" };
  const rows = (data ?? []) as { trip_id: string; destination: string; depart_at: string; status: TripView["status"]; last_content: string | null; last_created_at: string | null; updated_at: string }[];
  return { ok: true, chats: rows.map((row) => ({
    id: row.trip_id, destination: row.destination, departAt: row.depart_at, status: row.status,
    updatedAt: row.updated_at,
    lastMessage: row.last_content !== null && row.last_created_at !== null
      ? { content: row.last_content, createdAt: row.last_created_at } : null,
  })) };
}

/** RLS 篩選事件；建立／重連成功後補讀，避免列表漏掉連線前的訊息。 */
export function subscribeChatList(): () => void {
  const db = getSupabase();
  if (!db) return () => {};
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = () => {
    if (stopped || timer) return;
    timer = setTimeout(() => { timer = undefined; if (!stopped) emitDataChanged(); }, 300);
  };
  const channel = db.channel(`chat-list:${crypto.randomUUID()}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, refresh)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trips" }, refresh)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "trip_members" }, refresh)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trip_members" }, refresh)
    .subscribe((status) => { if (status === "SUBSCRIBED") refresh(); });
  return () => { stopped = true; clearTimeout(timer); void db.removeChannel(channel); };
}

const NOT_CONFIGURED = "尚未設定 Supabase 金鑰，暫時無法使用（請檢查 .env.local）";

interface MessageRow {
  id: number | string;
  trip_id: string;
  sender_id: string | null;
  content: string;
  created_at: string;
}

interface ProfileNameRow {
  id: string;
  nickname: string | null;
}

function isMessageRow(value: unknown): value is MessageRow {
  if (typeof value !== "object" || value === null) return false;
  if (!("id" in value) || !("trip_id" in value) || !("sender_id" in value) || !("content" in value) || !("created_at" in value)) {
    return false;
  }
  return (
    (typeof value.id === "number" || typeof value.id === "string") &&
    typeof value.trip_id === "string" &&
    (typeof value.sender_id === "string" || value.sender_id === null) &&
    typeof value.content === "string" &&
    typeof value.created_at === "string"
  );
}

function toMessageView(row: MessageRow, nickname: string | null, currentUserId: string): MessageView {
  return {
    id: String(row.id),
    tripId: row.trip_id,
    senderId: row.sender_id,
    senderNickname: nickname,
    isMine: row.sender_id === currentUserId,
    content: row.content,
    createdAt: row.created_at,
  };
}

function rpcResult(data: unknown): Result {
  if (typeof data !== "object" || data === null || !("ok" in data)) {
    return { ok: false, reason: "資料庫回傳無法辨識的結果" };
  }
  if (data.ok === true) return { ok: true };
  if (data.ok === false && "reason" in data && typeof data.reason === "string") {
    return { ok: false, reason: data.reason };
  }
  return { ok: false, reason: "資料庫回傳無法辨識的結果" };
}

async function runTripAction(
  action: string,
  args: Record<string, unknown>,
  failureMessage: string,
): Promise<Result> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  const { data, error } = await supabase.rpc(action, args);
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") {
      return { ok: false, reason: `${failureMessage}：服務尚未就緒，請通知管理者更新行程功能（${error.code}）` };
    }
    if (error.code === "PGRST203") {
      return { ok: false, reason: `${failureMessage}：服務版本不一致，請通知管理者檢查（${error.code}）` };
    }
    return { ok: false, reason: `${failureMessage}（${error.message}）` };
  }
  const result = rpcResult(data);
  if (result.ok) emitDataChanged();
  return result;
}

/** 團內訊息，依時間由舊到新 */
export async function listMessages(tripId: string): Promise<Result<{ messages: MessageView[] }>> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) return { ok: false, reason: `確認登入狀態失敗（${authError.message}）` };
  if (!authData.user) return { ok: false, reason: "請先登入後再進入聊天室" };

  const { data: rows, error } = await supabase
    .from("messages")
    .select("id,trip_id,sender_id,content,created_at")
    .eq("trip_id", tripId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .returns<MessageRow[]>();
  if (error) return { ok: false, reason: `讀取聊天室訊息失敗（${error.message}）` };

  const senderIds = [...new Set((rows ?? []).flatMap((row) => (row.sender_id ? [row.sender_id] : [])))];
  const namesById = new Map<string, string | null>();
  if (senderIds.length > 0) {
    const { data: profiles, error: profileError } = await supabase
      .from("profile_names")
      .select("id,nickname")
      .in("id", senderIds)
      .returns<ProfileNameRow[]>();
    if (profileError) return { ok: false, reason: `讀取團員暱稱失敗（${profileError.message}）` };
    for (const profile of profiles ?? []) namesById.set(profile.id, profile.nickname);
  }

  return {
    ok: true,
    messages: (rows ?? []).map((row) =>
      toMessageView(row, row.sender_id ? (namesById.get(row.sender_id) ?? null) : null, authData.user.id),
    ),
  };
}

export async function sendMessage(tripId: string, content: string): Promise<Result> {
  const text = content.trim();
  if (!text) return { ok: false, reason: "訊息不能是空的" };
  if (text.length > 500) return { ok: false, reason: "訊息最多 500 個字" };

  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  const { error } = await supabase.from("messages").insert({ trip_id: tripId, content: text });
  if (error) {
    const reason = error.code === "42501" ? "只有團內成員可以傳送訊息" : `傳送訊息失敗（${error.message}）`;
    return { ok: false, reason };
  }
  emitDataChanged();
  return { ok: true };
}

let subscriptionSequence = 0;

/** 訂閱新訊息，回傳取消訂閱的函式 */
export function subscribeMessages(tripId: string, onMessage: (m: MessageView) => void): () => void {
  const supabase = getSupabase();
  if (!supabase) return () => {};

  let stopped = false;
  let channel: ReturnType<typeof supabase.channel> | null = null;

  void supabase.auth.getUser().then(({ data, error }) => {
    if (stopped) return;
    if (error || !data.user) {
      emitDataChanged();
      return;
    }

    const currentUserId = data.user.id;
    channel = supabase
      .channel(`trip-messages:${tripId}:${++subscriptionSequence}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `trip_id=eq.${tripId}` },
        (payload) => {
          if (!isMessageRow(payload.new)) return;
          const row = payload.new;
          const emit = (nickname: string | null) => {
            if (!stopped) onMessage(toMessageView(row, nickname, currentUserId));
          };

          if (!row.sender_id) {
            if (!stopped) emitDataChanged();
            emit(null);
            return;
          }

          void supabase
            .from("profile_names")
            .select("id,nickname")
            .eq("id", row.sender_id)
            .maybeSingle<ProfileNameRow>()
            .then(({ data: profile, error: profileError }) => {
              if (profileError) {
                emitDataChanged();
                return;
              }
              emit(profile?.nickname ?? null);
            });
        },
      )
      .subscribe((status) => {
        if (stopped) return;
        // 補回初次讀取與訂閱建立之間（或斷線重連期間）送出的訊息。
        if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") emitDataChanged();
      });
  });

  return () => {
    stopped = true;
    if (channel) void supabase.removeChannel(channel);
  };
}

/** 主揪停止招募（招募中 → 已停止招募） */
export function closeRecruiting(tripId: string): Promise<Result> {
  return runTripAction("close_recruiting", { p_trip_id: tripId }, "停止招募失敗");
}

/** 主揪標記出發（已停止招募 → 已出發） */
export function departTrip(tripId: string): Promise<Result> {
  return runTripAction("depart_trip", { p_trip_id: tripId }, "標記出發失敗");
}

/** 主揪標記完成，並勾選未到場的成員（已出發 → 已完成） */
export function completeTrip(tripId: string, noShowIds: string[]): Promise<Result> {
  return runTripAction("complete_trip", { p_trip_id: tripId, p_no_show_ids: noShowIds }, "標記完成失敗");
}

/** 主揪取消行程（招募中或已停止招募 → 已取消） */
export function cancelTrip(tripId: string): Promise<Result> {
  return runTripAction("cancel_trip", { p_trip_id: tripId }, "取消行程失敗");
}

/** 成員退出；停止招募後退出會寫一筆信用紀錄 */
export function leaveTrip(tripId: string): Promise<Result> {
  return runTripAction("leave_trip", { p_trip_id: tripId }, "退出行程失敗");
}

/** 獨立讀取到場欄位，避免依賴其他頁面的行程資料是否載入新版欄位。 */
export async function listArrivalMembers(tripId: string): Promise<Result<{ members: MemberView[] }>> {
  const db = getSupabase();
  if (!db) return { ok: false, reason: NOT_CONFIGURED };
  const { data: auth, error: authError } = await db.auth.getUser();
  if (authError || !auth.user) return { ok: false, reason: "請先登入" };
  // trip_members 的 RLS 也允許看行程明細的人讀取，先確認本人有聊天室權限。
  const { data: mine, error: mineError } = await db.from("trip_members").select("status")
    .eq("trip_id", tripId).eq("user_id", auth.user.id).maybeSingle();
  if (mineError) return { ok: false, reason: "讀取到場名單失敗，請稍後再試" };
  if (!mine || !["joined", "completed", "no_show"].includes(mine.status)) {
    return { ok: false, reason: "只有團內成員可以查看到場名單" };
  }
  const { data: rows, error } = await db.from("trip_members")
    .select("user_id,role,status,arrived_at,arrived_by").eq("trip_id", tripId)
    .in("status", ["joined", "completed", "no_show"])
    .returns<{ user_id: string; role: MemberView["role"]; status: MemberView["status"]; arrived_at: string | null; arrived_by: ArrivalMethod | null }[]>();
  if (error) return { ok: false, reason: "讀取到場名單失敗，請稍後再試" };
  const names = new Map<string, string | null>();
  if (rows?.length) {
    const { data: profiles, error: nameError } = await db.from("profile_names").select("id,nickname")
      .in("id", rows.map((row) => row.user_id)).returns<ProfileNameRow[]>();
    if (nameError) return { ok: false, reason: "讀取團員暱稱失敗，請稍後再試" };
    for (const profile of profiles ?? []) names.set(profile.id, profile.nickname);
  }
  return { ok: true, members: (rows ?? []).map((row) => ({
    userId: row.user_id, nickname: names.get(row.user_id) ?? "（未設定）", role: row.role, status: row.status,
    isMe: row.user_id === auth.user.id, arrivedAt: row.arrived_at, arrivedBy: row.arrived_by,
  })) };
}

/** 只在按下「我到了」時取一次定位；後端計算 150 公尺距離，原始座標不保存。 */
export async function checkInArrival(tripId: string): Promise<Result> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return { ok: false, reason: "此裝置無法定位，請主揪手動確認到場" };
  }
  try {
    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    });
    return await runTripAction("check_in_arrival", {
      p_trip_id: tripId, p_lat: position.coords.latitude, p_lng: position.coords.longitude,
    }, "確認到場失敗");
  } catch {
    return { ok: false, reason: "無法取得定位或未允許定位權限，請重試或請主揪手動確認到場" };
  }
}

export function confirmArrival(tripId: string, userId: string): Promise<Result> {
  return runTripAction("confirm_arrival", { p_trip_id: tripId, p_user_id: userId }, "手動確認到場失敗");
}

export function markNoShow(tripId: string, userId: string): Promise<Result> {
  return runTripAction("mark_no_show", { p_trip_id: tripId, p_user_id: userId }, "標記未到場失敗");
}
