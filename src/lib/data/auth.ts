"use client";

/**
 * 登入與初次設定（擁有者：A）。頁面只透過這裡的函式存取 Supabase。
 * 所有函式回傳 `{ ok: true, ... }` 或 `{ ok: false, reason }`，頁面用 reason 顯示錯誤。
 */

import { useSyncExternalStore } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { NCCU_EMAIL, NCCU_EMAIL_HINT, type Gender, type MyProfile, type Result } from "./types";

const NOT_CONFIGURED = "尚未設定 Supabase 金鑰，暫時無法使用（請檢查 .env.local）";

/** 把 Supabase 回傳的錯誤轉成看得懂的中文 */
function explain(error: { message?: string; status?: number; code?: string }, stage: "send" | "verify"): string {
  const msg = error.message ?? "";
  if (msg.includes("nccu.edu.tw") || msg.includes("政大信箱")) return NCCU_EMAIL_HINT;
  if (error.status === 429 || error.code?.includes("rate_limit")) return "操作太頻繁，請稍等一下再試";
  if (stage === "verify") return "驗證碼錯誤或已過期，請確認後再試，或重寄一次";
  return `寄送失敗，請稍後再試（${msg}）`;
}

function normalize(email: string) {
  return email.trim().toLowerCase();
}

// ---- 登入動作 ----

export async function sendOtp(email: string): Promise<Result & { status?: number }> {
  const v = normalize(email);
  if (!NCCU_EMAIL.test(v)) return { ok: false, reason: NCCU_EMAIL_HINT };
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  const { error } = await supabase.auth.signInWithOtp({ email: v, options: { shouldCreateUser: true } });
  return error ? { ok: false, reason: explain(error, "send"), status: error.status } : { ok: true };
}

export async function verifyOtp(email: string, code: string): Promise<Result> {
  if (!/^\d{6}$/.test(code)) return { ok: false, reason: "請輸入 6 位數驗證碼" };
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  const { error } = await supabase.auth.verifyOtp({ email: normalize(email), token: code, type: "email" });
  if (error) return { ok: false, reason: explain(error, "verify") };
  // 剛用驗證碼登入：之後在頁面下方提示「設定密碼，下次不用收驗證碼」
  storage("session", "set", PASSWORD_OFFER_KEY, "1");
  return { ok: true };
  // 成功後 onAuthStateChange 會觸發，useAuth() 會自動更新
}

// ---- 密碼登入（第一次一定要先用驗證碼確認信箱，之後可以設定密碼） ----

export const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72; // Supabase（bcrypt）只看前 72 個位元組
const PASSWORD_OFFER_KEY = "yiqida:offer-password";
const LOGIN_MODE_KEY = "yiqida:login-mode";

/** 瀏覽器儲存空間可能被關閉（無痕、封鎖），讀寫失敗時當作沒有 */
function storage(which: "local" | "session", op: "get" | "set" | "remove", key: string, value = ""): string | null {
  try {
    if (typeof window === "undefined") return null;
    const area = which === "local" ? window.localStorage : window.sessionStorage;
    if (op === "get") return area.getItem(key);
    if (op === "set") area.setItem(key, value);
    else area.removeItem(key);
  } catch {
    // 忽略
  }
  return null;
}

export type LoginMode = "code" | "password";

/** 登入頁預設顯示哪一種登入方式：上次用密碼登入或設定過密碼的裝置，預設密碼 */
export function getLoginMode(): LoginMode {
  if (typeof window === "undefined") return "code";
  return storage("local", "get", LOGIN_MODE_KEY) === "password" ? "password" : "code";
}

export function setLoginMode(mode: LoginMode) {
  if (typeof window !== "undefined") storage("local", "set", LOGIN_MODE_KEY, mode);
}

export function checkPassword(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `密碼至少要 ${PASSWORD_MIN} 個字元`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX) return "密碼太長了，請縮短一點";
  if (/^\s|\s$/.test(password)) return "密碼前後不能有空白";
  return null;
}

/** 一般使用者的密碼登入；還沒設定密碼的人會得到同樣的錯誤訊息（不透露帳號是否存在） */
export async function signInWithPassword(email: string, password: string): Promise<Result> {
  const v = normalize(email);
  if (!NCCU_EMAIL.test(v)) return { ok: false, reason: NCCU_EMAIL_HINT };
  if (!password) return { ok: false, reason: "請輸入密碼" };
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  const { error } = await supabase.auth.signInWithPassword({ email: v, password });
  if (!error) {
    setLoginMode("password");
    return { ok: true };
  }
  if (error.status === 429 || error.code?.includes("rate_limit")) return { ok: false, reason: "嘗試太多次，請稍等幾分鐘再試，或改用驗證碼登入" };
  return { ok: false, reason: "信箱或密碼錯誤。還沒設定過密碼的話，請先用驗證碼登入" };
}

/** 設定或變更自己的登入密碼（必須已登入） */
export async function setPassword(password: string): Promise<Result> {
  const problem = checkPassword(password);
  if (problem) return { ok: false, reason: problem };
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  const { error } = await supabase.auth.updateUser({ password, data: { has_password: true } });
  if (error) {
    const code = error.code ?? "";
    if (code === "same_password") return { ok: false, reason: "新密碼不能和目前的密碼一樣" };
    if (code === "weak_password") return { ok: false, reason: "密碼太簡單了，請換一個比較難猜的" };
    if (code === "reauthentication_needed" || error.status === 401) return { ok: false, reason: "為了安全，請先登出，再用驗證碼登入一次後設定密碼" };
    if (error.status === 429) return { ok: false, reason: "操作太頻繁，請稍等一下再試" };
    return { ok: false, reason: `設定失敗，請再試一次（${error.message}）` };
  }
  setLoginMode("password");
  dismissPasswordOffer();
  await refreshProfile();
  return { ok: true };
}

/** 剛用驗證碼登入、還沒設定密碼時，要不要顯示「設定密碼」提示 */
export function shouldOfferPassword(): boolean {
  if (typeof window === "undefined") return false;
  return storage("session", "get", PASSWORD_OFFER_KEY) === "1";
}

export function dismissPasswordOffer() {
  if (typeof window !== "undefined") storage("session", "remove", PASSWORD_OFFER_KEY);
}

/**
 * 開發測試用的密碼登入：只有 .env.local 設定 NEXT_PUBLIC_DEV_LOGIN=true 時可用（正式網站不設定）。
 * 測試帳號在 dev 專案後台建立，或由 supabase/seed.sql 建立；一般使用者都是驗證碼登入，沒有密碼。
 */
export const DEV_LOGIN_ENABLED = process.env.NEXT_PUBLIC_DEV_LOGIN === "true";

export async function devSignInWithPassword(email: string, password: string): Promise<Result> {
  if (!DEV_LOGIN_ENABLED) return { ok: false, reason: "測試帳號登入只在開發環境開放" };
  const v = normalize(email);
  if (!NCCU_EMAIL.test(v)) return { ok: false, reason: NCCU_EMAIL_HINT };
  if (!password) return { ok: false, reason: "請輸入密碼" };
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  // 不經過 signInWithPassword()：測試帳號登入不改變這台裝置預設的登入方式
  const { error } = await supabase.auth.signInWithPassword({ email: v, password });
  if (!error) return { ok: true };
  if (error.status === 429) return { ok: false, reason: "操作太頻繁，請稍等一下再試" };
  return { ok: false, reason: "信箱或密碼錯誤（測試帳號要先在 dev 專案建立）" };
}

export async function signOut(): Promise<Result> {
  const supabase = getSupabase();
  if (!supabase) return { ok: true };
  const { error } = await supabase.auth.signOut();
  return error ? { ok: false, reason: `登出失敗，請再試一次（${error.message}）` } : { ok: true };
}

// ---- 個人資料 ----

interface ProfileRow {
  id: string;
  email: string;
  nickname: string | null;
  gender: Gender | null;
  terms_accepted_at: string | null;
  is_admin: boolean;
}

function toProfile(r: ProfileRow, hasPassword: boolean): MyProfile {
  return {
    id: r.id,
    email: r.email,
    nickname: r.nickname,
    gender: r.gender,
    termsAcceptedAt: r.terms_accepted_at,
    isAdmin: r.is_admin,
    hasPassword,
  };
}

/** 讀取目前登入者的 profile；未登入時 profile 為 null */
export async function getMyProfile(): Promise<Result<{ profile: MyProfile | null }>> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: true, profile: null };
  const { data, error } = await supabase
    .from("profiles")
    .select("id,email,nickname,gender,terms_accepted_at,is_admin")
    .eq("id", auth.user.id)
    .maybeSingle<ProfileRow>();
  if (error) return { ok: false, reason: `讀取個人資料失敗（${error.message}）` };
  // has_password 是 setPassword() 寫入的提示旗標，只影響畫面要不要提示設定密碼
  const hasPassword = auth.user.user_metadata?.has_password === true;
  return { ok: true, profile: data ? toProfile(data, hasPassword) : null };
}

/** 初次設定：同意條款、暱稱、性別。只能做一次，由資料庫函式 complete_onboarding 檢查 */
export async function completeOnboarding(nickname: string, gender: Gender): Promise<Result> {
  const nick = nickname.trim();
  if (nick.length < 1 || nick.length > 12) return { ok: false, reason: "暱稱需為 1–12 個字" };
  const supabase = getSupabase();
  if (!supabase) return { ok: false, reason: NOT_CONFIGURED };
  const { error } = await supabase.rpc("complete_onboarding", { p_nickname: nick, p_gender: gender });
  if (error && !error.message.includes("already_onboarded")) {
    return { ok: false, reason: `儲存失敗，請再試一次（${error.message}）` };
  }
  await refreshProfile();
  return { ok: true };
}

// ---- 登入狀態（給 layout 與登入頁用的 hook） ----

export type AuthState = { status: "loading" } | { status: "signedOut" } | { status: "signedIn"; profile: MyProfile };

const LOADING: AuthState = { status: "loading" };
let state: AuthState = LOADING;
let started = false;
const listeners = new Set<() => void>();

function set(next: AuthState) {
  state = next;
  listeners.forEach((l) => l());
}

async function loadProfile() {
  const r = await getMyProfile();
  if (!r.ok || !r.profile) return set({ status: "signedOut" });
  const p = r.profile;
  set({ status: "signedIn", profile: p });
}

function start() {
  if (started) return;
  started = true;
  const supabase = getSupabase();
  if (!supabase) return set({ status: "signedOut" });
  supabase.auth.onAuthStateChange((_event, session) => {
    if (!session) return set({ status: "signedOut" });
    // 不能在這個 callback 裡直接呼叫 supabase，延後到下一輪再讀 profile
    setTimeout(loadProfile, 0);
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

/** 個人資料有變動（例如完成初次設定）後重新讀取 */
export async function refreshProfile() {
  if (state.status === "signedIn") await loadProfile();
}

// ---- 登入後回到原本的頁面（?next=） ----

const NEXT_BASE = "https://yiqida.invalid";

/**
 * 把 ?next= 的值轉成安全的站內路徑（含 query string）。
 * 只接受以單一 / 開頭的站內路徑；外部網址、//、\、javascript: 等一律回首頁，
 * 也不回到登入頁或初次設定頁（避免繞圈）。
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/";
  if (/[\u0000-\u001f\u007f]/.test(raw)) return "/";
  try {
    const url = new URL(raw, NEXT_BASE);
    if (url.origin !== NEXT_BASE) return "/";
    if (/^\/(login|onboarding)(\/|$)/.test(url.pathname)) return "/";
    return url.pathname + url.search;
  } catch {
    return "/";
  }
}

/** 在網址後面加上 ?next=；回首頁時不加 */
export function withNext(path: string, next: string): string {
  return next === "/" ? path : `${path}?next=${encodeURIComponent(next)}`;
}

const noopSubscribe = () => () => {};

/** 目前網址 ?next= 指向的安全站內路徑（伺服器端與沒有 next 時為 "/"） */
export function useNextPath(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => safeNextPath(new URLSearchParams(window.location.search).get("next")),
    () => "/",
  );
}
