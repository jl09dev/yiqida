"use client";

/**
 * 團內聊天與行程狀態（擁有者：C）。
 * 目前內容呼叫假資料；C 要把每個函式改成 Supabase（聊天用 Realtime），函式名稱、參數、回傳格式不要改。
 * 寫入成功後記得呼叫 emitDataChanged()，畫面才會更新。
 */

import * as demo from "@/lib/store";
import { ME, type Message } from "@/mock/data";
import { emitDataChanged, onDataChanged } from "./hooks";
import { snapshot } from "./mock-views";
import type { MessageView, Result } from "./types";

function toMessageView(m: Message): MessageView {
  const s = snapshot();
  return {
    id: m.id,
    tripId: m.tripId,
    senderId: m.senderId,
    senderNickname: m.senderId ? demo.nicknameOf(s, m.senderId) : null,
    isMine: m.senderId === ME,
    content: m.content,
    createdAt: m.createdAt,
  };
}

/** 團內訊息，依時間由舊到新 */
export async function listMessages(tripId: string): Promise<Result<{ messages: MessageView[] }>> {
  const messages = snapshot()
    .messages.filter((m) => m.tripId === tripId)
    .map(toMessageView);
  return { ok: true, messages };
}

export async function sendMessage(tripId: string, content: string): Promise<Result> {
  if (!content.trim()) return { ok: false, reason: "訊息不能是空的" };
  demo.sendMessage(tripId, content);
  return { ok: true };
}

/**
 * 訂閱新訊息，回傳取消訂閱的函式。
 * 正式版用 Supabase Realtime 監聽 messages 的 INSERT。
 */
export function subscribeMessages(tripId: string, onMessage: (m: MessageView) => void): () => void {
  const seen = new Set(snapshot().messages.filter((m) => m.tripId === tripId).map((m) => m.id));
  return onDataChanged(() => {
    for (const m of snapshot().messages) {
      if (m.tripId === tripId && !seen.has(m.id)) {
        seen.add(m.id);
        onMessage(toMessageView(m));
      }
    }
  });
}

function done(r: { ok: true } | { ok: false; reason: string }): Result {
  if (!r.ok) return r;
  emitDataChanged();
  return { ok: true };
}

/** 主揪停止招募（招募中 → 已停止招募） */
export async function closeRecruiting(tripId: string): Promise<Result> {
  return done(demo.setTripStatus(tripId, "close"));
}

/** 主揪標記出發（已停止招募 → 已出發） */
export async function departTrip(tripId: string): Promise<Result> {
  return done(demo.setTripStatus(tripId, "depart"));
}

/** 主揪標記完成，並勾選未到場的成員（已出發 → 已完成） */
export async function completeTrip(tripId: string, noShowIds: string[]): Promise<Result> {
  return done(demo.completeTrip(tripId, noShowIds));
}

/** 主揪取消行程（招募中或已停止招募 → 已取消） */
export async function cancelTrip(tripId: string): Promise<Result> {
  return done(demo.setTripStatus(tripId, "cancel"));
}

/** 成員退出；停止招募後退出會寫一筆信用紀錄 */
export async function leaveTrip(tripId: string): Promise<Result> {
  return done(demo.leaveTrip(tripId));
}
