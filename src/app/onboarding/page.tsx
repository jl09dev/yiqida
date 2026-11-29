"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Field, Splash, VerifiedBadge, cx, inputClass } from "@/components/ui";
import { refreshProfile, signOut, useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

type Gender = "male" | "female";

export default function OnboardingPage() {
  const auth = useAuth();
  const router = useRouter();
  const [agree, setAgree] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [nickname, setNickname] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const redirect = auth.status === "signedOut" ? "/login" : auth.status === "signedIn" && auth.profile.terms_accepted_at ? "/" : null;
  useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);

  if (auth.status !== "signedIn" || redirect) return <Splash />;

  const nick = nickname.trim();
  const valid = agree && nick.length >= 1 && nick.length <= 12 && gender !== null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || !supabase) return;
    setBusy(true);
    setError("");
    const { error: err } = await supabase.rpc("complete_onboarding", { p_nickname: nick, p_gender: gender });
    if (err && !err.message.includes("already_onboarded")) {
      setBusy(false);
      return setError(`儲存失敗，請再試一次（${err.message}）`);
    }
    await refreshProfile(); // 讀到新的 profile 後，上面的 effect 會導到首頁
  }

  return (
    <main className="flex flex-1 flex-col px-6 pt-10 pb-10">
      <h1 className="text-2xl font-bold">歡迎加入一起搭</h1>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
        <span className="break-all">{auth.profile.email}</span>
        <VerifiedBadge />
      </div>

      <form className="mt-8 space-y-6" onSubmit={submit}>
        <Field label="暱稱" hint="同行者會看到這個名字，1–12 個字">
          <input className={inputClass} value={nickname} maxLength={12} onChange={(e) => setNickname(e.target.value)} placeholder="例如：小安" />
        </Field>

        <div>
          <span className="mb-1.5 block text-sm font-medium">性別</span>
          <div className="grid grid-cols-2 gap-3">
            {(["male", "female"] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGender(g)}
                className={cx("h-11 rounded-xl border text-[15px]", gender === g ? "border-brand bg-brand-soft font-medium" : "border-line bg-white")}
              >
                {g === "male" ? "男" : "女"}
              </button>
            ))}
          </div>
          <span className="mt-1 block text-xs text-muted">用於「限同性別」的同行條件。設定後無法自行修改，請確認後再送出</span>
        </div>

        <div className="rounded-2xl border border-line bg-white p-4">
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span className="text-sm leading-relaxed">
              我已閱讀並同意
              <button type="button" className="mx-1 font-medium underline underline-offset-2" onClick={() => setShowTerms((v) => !v)}>
                使用條款與隱私權政策
              </button>
            </span>
          </label>
          {showTerms && (
            <ul className="mt-3 list-disc space-y-1.5 border-t border-line pt-3 pl-5 text-xs leading-relaxed text-muted">
              <li>（草稿摘要，正式條款於第 4 批提供）</li>
              <li>一起搭只協助媒合，不叫車、不代收代付；叫車與付款由主揪在外部處理，費用預設 AA。</li>
              <li>我們只確認你擁有政大信箱，不代表確認學生身分。</li>
              <li>退出、未到場會留下紀錄；互評與回報僅用於維護使用品質。</li>
              <li>聊天訊息於行程結束後一段時間自動刪除；你可以隨時申請刪除帳號。</li>
            </ul>
          )}
        </div>

        {error && <p className="text-sm font-medium">{error}</p>}
        <Button type="submit" block disabled={!valid || busy}>
          {busy ? "儲存中…" : "完成設定，開始找團"}
        </Button>
        <button type="button" className="mx-auto block text-sm text-muted" onClick={() => signOut()}>
          改用其他信箱登入
        </button>
      </form>
    </main>
  );
}
