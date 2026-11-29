"use client";

/** 登入狀態：Supabase 的登入工作階段 + 自己的 profile 資料列 */

import { useSyncExternalStore } from "react";
import { supabase } from "./supabase";

export interface DbProfile {
  id: string;
  email: string;
  nickname: string | null;
  gender: "male" | "female" | null;
  terms_accepted_at: string | null;
  is_admin: boolean;
}

export type AuthState = { status: "loading" } | { status: "signedOut" } | { status: "signedIn"; profile: DbProfile };

const LOADING: AuthState = { status: "loading" };
let state: AuthState = LOADING;
let started = false;
const listeners = new Set<() => void>();

function set(next: AuthState) {
  state = next;
  listeners.forEach((l) => l());
}

async function loadProfile(userId: string) {
  if (!supabase) return;
  const { data } = await supabase.from("profiles").select("id,email,nickname,gender,terms_accepted_at,is_admin").eq("id", userId).maybeSingle();
  set(data ? { status: "signedIn", profile: data as DbProfile } : { status: "signedOut" });
}

function start() {
  if (started) return;
  started = true;
  if (!supabase) return set({ status: "signedOut" });
  supabase.auth.onAuthStateChange((_event, session) => {
    if (!session) return set({ status: "signedOut" });
    // 不能在這個 callback 裡直接呼叫 supabase，延後到下一輪再讀 profile
    setTimeout(() => loadProfile(session.user.id), 0);
  });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  start();
  return () => listeners.delete(cb);
}

export function useAuth(): AuthState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => LOADING,
  );
}

/** 初次設定完成後重新讀取 profile */
export async function refreshProfile() {
  if (state.status === "signedIn") await loadProfile(state.profile.id);
}

export async function signOut() {
  await supabase?.auth.signOut();
}

export const NCCU_EMAIL = /^[^\s@]+@nccu\.edu\.tw$/i;
