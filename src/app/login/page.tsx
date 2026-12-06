"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button, Splash, inputClass } from "@/components/ui";
import {
  DEV_LOGIN_ENABLED,
  devSignInWithPassword,
  getLoginMode,
  sendOtp,
  setLoginMode,
  signInWithPassword,
  useAuth,
  useNextPath,
  verifyOtp,
  withNext,
  type LoginMode,
} from "@/lib/data/auth";

const noopSubscribe = () => () => {};

export default function LoginPage() {
  const auth = useAuth();
  const router = useRouter();
  // 這台裝置上次用密碼登入（或設定過密碼），預設顯示密碼登入；使用者切換後以切換的為準
  const storedMode = useSyncExternalStore(noopSubscribe, getLoginMode, () => "code" as LoginMode);
  const [chosenMode, setMode] = useState<LoginMode | null>(null);
  const mode = chosenMode ?? storedMode;
  const [password, setPasswordValue] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const cooldownUntil = useRef(0);
  const sending = useRef(false);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  // 已登入：回到原本要去的頁面（?next=）；還沒完成初次設定就先去設定頁，並把 next 一路帶過去
  const nextPath = useNextPath();
  const next = auth.status === "signedIn" ? (auth.profile.termsAcceptedAt ? nextPath : withNext("/onboarding", nextPath)) : null;
  useEffect(() => {
    if (next) router.replace(next);
  }, [next, router]);

  if (auth.status === "loading" || next) return <Splash />;

  function startCooldown() {
    cooldownUntil.current = Date.now() + 60_000;
    setCooldown(60);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((cooldownUntil.current - Date.now()) / 1000));
      setCooldown(seconds);
      if (!seconds && timer.current) clearInterval(timer.current);
    }, 1000);
  }

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    if (sending.current || Date.now() < cooldownUntil.current) return;
    sending.current = true;
    setError("");
    setBusy(true);
    try {
      const r = await sendOtp(email);
      if (!r.ok) {
        setError(r.reason);
        if (r.status === 429 || r.reason.includes("操作太頻繁")) startCooldown();
      } else {
        startCooldown();
        setStep("code");
      }
    } catch {
      setError("寄送失敗，請稍後再試");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function switchMode(next: LoginMode) {
    setMode(next);
    setLoginMode(next);
    setError("");
    setStep("email");
    setCode("");
    setPasswordValue("");
  }

  async function passwordLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const r = await signInWithPassword(email, password);
    setBusy(false);
    if (!r.ok) setError(r.reason);
    // 成功後登入狀態會更新，上面的 effect 會自動導頁
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const r = await verifyOtp(email, code);
    setBusy(false);
    if (!r.ok) setError(r.reason);
    // 成功後登入狀態會更新，上面的 effect 會自動導頁
  }

  return (
    <main className="flex flex-1 flex-col px-6 pt-16 pb-10">
      <div className="mb-10">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-2xl text-white">搭</div>
        <h1 className="text-2xl font-bold">一起搭</h1>
        <p className="mt-1 text-muted">政大同學的計程車共乘</p>
      </div>

      {step === "email" && (
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-zinc-100 p-1 text-sm" role="tablist" aria-label="登入方式">
          {(
            [
              ["code", "驗證碼登入"],
              ["password", "密碼登入"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => switchMode(value)}
              className={mode === value ? "rounded-lg bg-white py-2 font-medium shadow-sm" : "py-2 text-muted"}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {step === "email" && mode === "password" ? (
        <form onSubmit={passwordLogin} className="space-y-4" noValidate>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">學校信箱</span>
            <input
              className={inputClass}
              type="email"
              inputMode="email"
              autoComplete="username"
              placeholder="學號@nccu.edu.tw 或 @g.nccu.edu.tw"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">密碼</span>
            <div className="relative">
              <input
                className={`${inputClass} pr-16`}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="你設定的密碼"
                value={password}
                onChange={(e) => {
                  setPasswordValue(e.target.value);
                  setError("");
                }}
              />
              <button
                type="button"
                className="absolute inset-y-0 right-2 my-auto h-8 rounded-md px-2 text-xs text-muted"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "隱藏密碼" : "顯示密碼"}
              >
                {showPassword ? "隱藏" : "顯示"}
              </button>
            </div>
          </label>
          {error && <p className="text-sm font-medium">{error}</p>}
          <Button type="submit" block disabled={!email.trim() || !password || busy}>
            {busy ? "登入中…" : "登入"}
          </Button>
          <p className="text-xs leading-relaxed text-muted">
            還沒有密碼，或忘記密碼？
            <button type="button" className="font-medium text-ink underline underline-offset-4" onClick={() => switchMode("code")}>
              改用驗證碼登入
            </button>
            ，登入後可以在「我的行程」設定新密碼。
          </p>
        </form>
      ) : step === "email" ? (
        <form onSubmit={sendCode} className="space-y-4" noValidate>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">學校信箱</span>
            <input
              className={inputClass}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="學號@nccu.edu.tw 或 @g.nccu.edu.tw"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
              autoFocus
            />
          </label>
          <p className="text-xs leading-relaxed text-muted">請固定使用同一個政大信箱登入（@nccu.edu.tw 與 @g.nccu.edu.tw 會被視為不同帳號）</p>
          {error && <p className="text-sm font-medium">{error}</p>}
          <Button type="submit" block disabled={!email.trim() || busy || cooldown > 0}>
            {busy ? "寄送中…" : cooldown > 0 ? `${cooldown} 秒後可重寄` : "寄送驗證碼"}
          </Button>
          <p className="text-xs leading-relaxed text-muted">
            我們會寄 6 位數驗證碼到你的政大信箱，只用來確認你是政大信箱的擁有者。第一次登入後可以設定密碼，之後就不用再收驗證碼。
          </p>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-4" noValidate>
          <div>
            <p className="text-sm text-muted">驗證碼已寄到</p>
            <p className="font-medium break-all">{email.trim().toLowerCase()}</p>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">6 位數驗證碼</span>
            <input
              className={`${inputClass} text-center text-2xl tracking-[0.5em]`}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="······"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                setError("");
              }}
              autoFocus
            />
          </label>
          {error && <p className="text-sm font-medium">{error}</p>}
          <Button type="submit" block disabled={code.length !== 6 || busy}>
            {busy ? "驗證中…" : "登入"}
          </Button>
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              className="text-muted"
              onClick={() => {
                setStep("email");
                setCode("");
                setError("");
              }}
            >
              ← 換一個信箱
            </button>
            <button type="button" className="font-medium disabled:font-normal disabled:text-muted" disabled={cooldown > 0 || busy} onClick={() => sendCode()}>
              {cooldown > 0 ? `${cooldown} 秒後可重寄` : "重寄驗證碼"}
            </button>
          </div>
          <p className="text-xs text-muted">驗證碼 10 分鐘內有效。沒收到的話，請檢查垃圾郵件匣。</p>
        </form>
      )}

      {DEV_LOGIN_ENABLED && step === "email" && mode === "code" && <DevLogin />}
    </main>
  );
}

/** 開發環境才出現的測試帳號登入（NEXT_PUBLIC_DEV_LOGIN=true） */
function DevLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="mt-10 space-y-3 rounded-2xl border border-dashed border-zinc-400 p-4"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        setBusy(true);
        const r = await devSignInWithPassword(email, password);
        setBusy(false);
        if (!r.ok) setError(r.reason);
        // 成功後登入狀態會更新，頁面會自動導頁
      }}
    >
      <div>
        <p className="text-sm font-medium">開發測試登入</p>
        <p className="text-xs text-muted">只在開發環境出現，正式網站沒有這個區塊。用 dev 專案裡建立的測試帳號登入。</p>
      </div>
      <input
        className={inputClass}
        type="email"
        autoComplete="username"
        placeholder="測試帳號信箱，例如 test-a1@nccu.edu.tw"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <input
        className={inputClass}
        type="password"
        autoComplete="current-password"
        placeholder="密碼"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error && <p className="text-sm font-medium">{error}</p>}
      <Button type="submit" variant="secondary" block disabled={!email.trim() || !password || busy}>
        {busy ? "登入中…" : "用測試帳號登入"}
      </Button>
    </form>
  );
}
