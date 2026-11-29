"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Splash, inputClass } from "@/components/ui";
import { NCCU_EMAIL, useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

/** 把 Supabase 回傳的錯誤轉成看得懂的中文 */
function explain(error: { message: string; status?: number; code?: string }, stage: "send" | "verify") {
  const msg = error.message ?? "";
  if (msg.includes("nccu.edu.tw") || msg.includes("政大信箱")) return "只接受政大信箱（@nccu.edu.tw 結尾）";
  if (error.status === 429 || error.code?.includes("rate_limit")) return "操作太頻繁，請稍等一下再試";
  if (stage === "verify") return "驗證碼錯誤或已過期，請確認後再試，或重寄一次";
  return `寄送失敗，請稍後再試（${msg}）`;
}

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

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  // 已登入：依是否完成初次設定決定去哪一頁
  const next = auth.status === "signedIn" ? (auth.profile.terms_accepted_at ? "/" : "/onboarding") : null;
  useEffect(() => {
    if (next) router.replace(next);
  }, [next, router]);

  if (auth.status === "loading" || next) return <Splash />;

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

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    const v = email.trim().toLowerCase();
    if (!NCCU_EMAIL.test(v)) return setError("只接受政大信箱（@nccu.edu.tw 結尾）");
    if (!supabase) return setError("尚未設定 Supabase 金鑰，暫時無法寄送驗證碼");
    setError("");
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithOtp({ email: v, options: { shouldCreateUser: true } });
    setBusy(false);
    if (err) return setError(explain(err, "send"));
    setStep("code");
    startCooldown();
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError("請輸入 6 位數驗證碼");
    if (!supabase) return;
    setError("");
    setBusy(true);
    const { error: err } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: "email" });
    setBusy(false);
    if (err) setError(explain(err, "verify"));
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
              placeholder="學號@nccu.edu.tw"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
              autoFocus
            />
          </label>
          {error && <p className="text-sm font-medium">{error}</p>}
          <Button type="submit" block disabled={!email.trim() || busy}>
            {busy ? "寄送中…" : "寄送驗證碼"}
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
    </main>
  );
}
