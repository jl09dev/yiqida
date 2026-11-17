"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Field, Splash, VerifiedBadge, cx, inputClass } from "@/components/ui";
import { completeOnboarding, getMe, useDemo } from "@/lib/store";
import type { Gender } from "@/mock/data";

export default function OnboardingPage() {
  const s = useDemo();
  const router = useRouter();
  const me = s ? getMe(s) : undefined;
  const [agree, setAgree] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [nickname, setNickname] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);

  const notLoggedIn = !!s && (!s.loggedIn || !me);
  useEffect(() => {
    if (notLoggedIn) router.replace("/login");
  }, [notLoggedIn, router]);

  if (!s || !me) return <Splash />;

  const nick = nickname.trim();
  const valid = agree && nick.length >= 1 && nick.length <= 12 && gender !== null;

  return (
    <main className="flex flex-1 flex-col px-6 pt-10 pb-10">
      <h1 className="text-2xl font-bold">歡迎加入一起搭</h1>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
        <span className="break-all">{me.email}</span>
        <VerifiedBadge />
      </div>

      <form
        className="mt-8 space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid || !gender) return;
          completeOnboarding(nick, gender);
          router.replace("/");
        }}
      >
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
                className={cx(
                  "h-11 rounded-xl border text-[15px] transition",
                  gender === g ? "border-brand bg-brand-soft font-medium text-brand" : "border-line bg-white",
                )}
              >
                {g === "male" ? "男" : "女"}
              </button>
            ))}
          </div>
          <span className="mt-1 block text-xs text-muted">用於「限同性別」的同行條件，不會公開顯示在行程列表</span>
        </div>

        <div className="rounded-2xl border border-line bg-white p-4">
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span className="text-sm leading-relaxed">
              我已閱讀並同意
              <button type="button" className="mx-1 text-brand underline underline-offset-2" onClick={() => setShowTerms((v) => !v)}>
                使用條款與隱私權政策
              </button>
            </span>
          </label>
          {showTerms && (
            <ul className="mt-3 list-disc space-y-1.5 border-t border-line pt-3 pl-5 text-xs leading-relaxed text-muted">
              <li>（Demo 摘要，正式條款於第 4 批提供）</li>
              <li>一起搭只協助媒合，不叫車、不代收代付；叫車與付款由主揪在外部處理，費用預設 AA。</li>
              <li>我們只確認你擁有政大信箱，不代表確認學生身分。</li>
              <li>退出、未到場會留下紀錄；互評與回報僅用於維護使用品質。</li>
              <li>聊天訊息於行程結束後一段時間自動刪除；你可以隨時申請刪除帳號。</li>
            </ul>
          )}
        </div>

        <Button type="submit" block disabled={!valid}>
          完成設定，開始找團
        </Button>
      </form>
    </main>
  );
}
