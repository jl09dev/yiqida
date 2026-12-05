"use client";

/** 設定／變更登入密碼（擁有者：A）。必須先登入；第一次一定是用驗證碼確認過政大信箱。 */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Splash, TopBar, inputClass, toast } from "@/components/ui";
import { PASSWORD_MIN, checkPassword, setPassword, useAuth, useNextPath } from "@/lib/data/auth";

export default function PasswordPage() {
  const auth = useAuth();
  const router = useRouter();
  const next = useNextPath();
  const [password, setPasswordValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (auth.status !== "signedIn") return <Splash />;
  const me = auth.profile;
  const title = me.hasPassword ? "變更密碼" : "設定密碼";
  const done = next === "/" ? "/me" : next;

  // 打字時只在長度不夠或兩次不同時提示，送出時再完整檢查
  const lengthHint = password && password.length < PASSWORD_MIN ? `還差 ${PASSWORD_MIN - password.length} 個字元` : "";
  const mismatch = confirm && confirm !== password ? "兩次輸入的密碼不一樣" : "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const problem = checkPassword(password) ?? (password !== confirm ? "兩次輸入的密碼不一樣" : null);
    if (problem) return setError(problem);
    setBusy(true);
    const r = await setPassword(password);
    setBusy(false);
    if (!r.ok) return setError(r.reason);
    toast(me.hasPassword ? "密碼已更新" : "密碼設定好了，下次可以直接用密碼登入");
    router.replace(done);
  }

  return (
    <div className="flex flex-col">
      <TopBar title={title} back="/me" />
      <form onSubmit={submit} className="space-y-4 p-4" noValidate>
        <div className="rounded-xl bg-zinc-50 p-3 text-sm leading-relaxed text-muted">
          設定後，下次登入只要輸入 <span className="font-medium break-all text-ink">{me.email}</span> 和密碼，不用再收驗證碼。
          忘記密碼時，一樣可以用驗證碼登入再重設。
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">{me.hasPassword ? "新密碼" : "密碼"}</span>
          <div className="relative">
            <input
              className={`${inputClass} pr-16`}
              type={show ? "text" : "password"}
              autoComplete="new-password"
              placeholder={`至少 ${PASSWORD_MIN} 個字元`}
              value={password}
              onChange={(e) => {
                setPasswordValue(e.target.value);
                setError("");
              }}
              autoFocus
            />
            <button
              type="button"
              className="absolute inset-y-0 right-2 my-auto h-8 rounded-md px-2 text-xs text-muted"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? "隱藏密碼" : "顯示密碼"}
            >
              {show ? "隱藏" : "顯示"}
            </button>
          </div>
          {lengthHint && <span className="mt-1 block text-xs text-muted">{lengthHint}</span>}
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">再輸入一次</span>
          <input
            className={inputClass}
            type={show ? "text" : "password"}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              setError("");
            }}
          />
          {mismatch && <span className="mt-1 block text-xs font-medium">{mismatch}</span>}
        </label>

        {error && <p className="text-sm font-medium">{error}</p>}
        <Button type="submit" block disabled={!password || !confirm || busy}>
          {busy ? "儲存中…" : title}
        </Button>
        <p className="text-xs leading-relaxed text-muted">請不要用和其他網站一樣的密碼。這個密碼只用來登入一起搭，我們看不到你的密碼。</p>
      </form>
    </div>
  );
}
