"use client";

/**
 * 假資料 → 頁面資料形狀的轉換（擁有者：A，第 2 階段整合後刪除）。
 * 只給 src/lib/data/ 各模組在「還沒接 Supabase」時使用。B、C、D 改成真資料後就不需要它。
 */

import { activeMembers, getDemoSnapshot, getMe, getProfile, myMembership, nicknameOf, type DemoState } from "@/lib/store";
import { ME, type Trip } from "@/mock/data";
import { placeOf, type MemberView, type TripView } from "./types";

/** 模擬網路延遲為 0 的非同步讀取 */
export function snapshot(): DemoState {
  return getDemoSnapshot();
}

export function memberViews(s: DemoState, tripId: string): MemberView[] {
  return activeMembers(s, tripId).map((m) => ({
    userId: m.userId,
    nickname: nicknameOf(s, m.userId),
    role: m.role,
    status: m.status,
    isMe: m.userId === ME,
  }));
}

export function toTripView(s: DemoState, t: Trip): TripView {
  const members = memberViews(s, t.id);
  const mine = myMembership(s, t.id);
  const host = getProfile(s, t.hostId);
  const me = getMe(s);
  return {
    id: t.id,
    pickup: t.pickup,
    destination: t.destination,
    destCoord: t.destCoord ?? placeOf(t.destination)?.coord ?? null,
    departAt: t.departAt,
    maxMembers: t.maxMembers,
    genderPref: t.genderPref,
    note: t.note,
    status: t.status,
    createdAt: t.createdAt,
    host: { id: t.hostId, nickname: host?.nickname || "（未設定）" },
    memberCount: members.length,
    members,
    myRole: mine?.role ?? null,
    myStatus: mine?.status ?? null,
    meetsGenderPref: t.genderPref === "any" || (!!host && !!me && host.gender === me.gender),
  };
}
