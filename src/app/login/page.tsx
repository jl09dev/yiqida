"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Splash, inputClass } from "@/components/ui";
import { DEV_LOGIN_ENABLED, devSignInWithPassword, sendOtp, useAuth, useNextPath, verifyOtp, withNext } from "@/lib/data/auth";

export default function LoginPage() {
  const auth = useAuth();
  const router = useRouter();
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

      {step === "email" ? (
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
          <p className="text-xs leading-relaxed text-muted">我們會寄 6 位數驗證碼到你的政大信箱，只用來確認你是政大信箱的擁有者。</p>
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

      {DEV_LOGIN_ENABLED && step === "email" && <DevLogin />}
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
