"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Splash, inputClass } from "@/components/ui";
import { NCCU_EMAIL, getDemoSnapshot, getMe, login, useDemo } from "@/lib/store";

export default function LoginPage() {
  const s = useDemo();
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  // 已登入就直接進首頁
  const alreadyIn = !!s?.loggedIn && !!(s && getMe(s)?.termsAcceptedAt);
  useEffect(() => {
    if (alreadyIn) router.replace("/");
  }, [alreadyIn, router]);

  if (!s || alreadyIn) return <Splash />;

  function startCooldown() {
    setCooldown(60);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => {
      setCooldown((c) => {
        if (c <= 1 && timer.current) clearInterval(timer.current);
        return Math.max(0, c - 1);
      });
    }, 1000);
  }

  function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    const v = email.trim();
    if (!NCCU_EMAIL.test(v)) {
      setError("只接受政大信箱（@nccu.edu.tw 結尾）");
      return;
    }
    setError("");
    setStep("code");
    startCooldown();
  }

  function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("請輸入 6 位數驗證碼");
      return;
    }
    login(email);
    // login() 會同步更新資料，直接讀最新狀態決定下一頁
    const me = getMe(getDemoSnapshot());
    router.replace(me?.termsAcceptedAt ? "/" : "/onboarding");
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
              placeholder="學號@nccu.edu.tw"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
              autoFocus
            />
          </label>
          {error && <p className="text-sm font-medium text-ink">{error}</p>}
          <Button type="submit" block disabled={!email.trim()}>
            寄送驗證碼
          </Button>
          <p className="text-xs leading-relaxed text-muted">我們會寄 6 位數驗證碼到你的政大信箱，只用來確認你是政大信箱的擁有者。</p>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-4" noValidate>
          <div>
            <p className="text-sm text-muted">驗證碼已寄到</p>
            <p className="font-medium break-all">{email.trim()}</p>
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
          <p className="rounded-lg bg-zinc-100 px-3 py-2 text-xs font-medium text-ink">Demo：輸入任意 6 位數字即可通過</p>
          {error && <p className="text-sm font-medium text-ink">{error}</p>}
          <Button type="submit" block disabled={code.length !== 6}>
            登入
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
            <button type="button" className="text-brand disabled:text-muted" disabled={cooldown > 0} onClick={() => sendCode()}>
              {cooldown > 0 ? `${cooldown} 秒後可重寄` : "重寄驗證碼"}
            </button>
          </div>
          <p className="text-xs text-muted">驗證碼 10 分鐘內有效。沒收到的話，請檢查垃圾郵件匣。</p>
        </form>
      )}
    </main>
  );
}
