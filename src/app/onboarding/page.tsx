"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Field, Sheet, Splash, VerifiedBadge, cx, inputClass } from "@/components/ui";
import { completeOnboarding, signOut, useAuth, useNextPath, withNext } from "@/lib/data/auth";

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

  // 完成設定後回到原本要去的頁面（?next=）；被登出時把 next 帶回登入頁
  const nextPath = useNextPath();
  const redirect =
    auth.status === "signedOut" ? withNext("/login", nextPath) : auth.status === "signedIn" && auth.profile.termsAcceptedAt ? nextPath : null;
  useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);

  if (auth.status !== "signedIn" || redirect) return <Splash />;

  const nick = nickname.trim();
  const valid = agree && nick.length >= 1 && nick.length <= 12 && gender !== null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || !gender) return;
    setBusy(true);
    setError("");
    const r = await completeOnboarding(nick, gender);
    if (!r.ok) {
      setBusy(false);
      return setError(r.reason);
    }
    // 讀到新的 profile 後，上面的 effect 會導到原本要去的頁面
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
        </div>

        {error && <p className="text-sm font-medium">{error}</p>}
        <Button type="submit" block disabled={!valid || busy}>
          {busy ? "儲存中…" : "完成設定，開始找團"}
        </Button>
        <button type="button" className="mx-auto block text-sm text-muted" onClick={() => signOut()}>
          改用其他信箱登入
        </button>
      </form>
      <Sheet open={showTerms} onClose={() => setShowTerms(false)} title="使用條款與隱私權政策">
        <div className="space-y-6 text-sm leading-6 text-ink">
          <section className="space-y-2">
            <h2 className="font-semibold">使用條款</h2>
            <h3 className="font-medium">一、服務性質</h3>
            <p>一起搭是學生課程專案開發的計程車共乘媒合平台，不提供計程車運輸、叫車派遣、代收代付或金流服務。</p>
            <h3 className="font-medium">二、帳戶與使用資格</h3>
            <p>使用者須以符合平台規定的政大電子郵件信箱完成驗證。電子郵件驗證僅代表使用者可使用該信箱，不代表平台已確認其真實身分或在學資格。</p>
            <h3 className="font-medium">三、共乘與費用分攤</h3>
            <p>使用者應自行協調集合時間、搭乘安排、叫車方式及車資分攤。平台不參與付款或代為處理款項。</p>
            <h3 className="font-medium">四、使用者行為</h3>
            <p>不得冒用身分、散布不實資訊、騷擾他人、惡意開團、濫用評分與回報功能，或從事違法及危害他人安全的行為。</p>
            <h3 className="font-medium">五、退出與未到場</h3>
            <p>無法依約搭乘時應儘早通知同行者並退出行程。停止招募後退出或未到場，可能依平台規則留下信用紀錄；現階段不自動扣分或停權。</p>
            <h3 className="font-medium">六、互評及問題回報</h3>
            <p>應根據實際經驗進行評分及回報，不得提供虛假或惡意內容。管理者得依平台規則處理問題回報。</p>
            <h3 className="font-medium">七、至十、責任、服務調整、個資與聯絡</h3>
            <p>使用者應自行注意人身與財物安全。平台為課程試辦服務，可能因測試、維護或功能調整而變更。個人資料請參閱下方隱私權政策；正式聯絡方式待專案負責人確認。</p>
          </section>
          <section className="space-y-2 border-t border-line pt-5">
            <h2 className="font-semibold">隱私權政策</h2>
            <h3 className="font-medium">一、蒐集與使用</h3>
            <p>平台依功能蒐集政大信箱、使用者識別碼、暱稱、性別、條款同意紀錄、行程、聊天、互評、信用事件、問題回報及必要的技術資料，用於驗證、媒合、行程協調、安全維護、爭議處理及試辦評估。</p>
            <h3 className="font-medium">二、利用與分享</h3>
            <p>其他使用者只能依權限查看必要資訊；團內聊天限具有權限的成員存取，管理者的內部回報處理決定不向一般回報者公開。服務使用 Supabase、Vercel、Google Gmail（依部署設定）及 OpenStreetMap／Nominatim。</p>
            <h3 className="font-medium">三、定位與路線</h3>
            <p>到場確認使用位置判斷 150 公尺範圍，只保存結果、時間及方式，不另存原始座標。行程中僅主揪在主動同意且頁面開啟時分享位置，約每 15 秒更新；團員與管理者依權限查看路線。</p>
            <h3 className="font-medium">四、保存、安全與權利</h3>
            <p>聊天訊息與路線、回報紀錄及帳戶資料的保存期限目前仍待團隊確認與實作，這些文字不是已啟用的自動刪除承諾。平台透過驗證、資料庫權限與角色限制降低風險；使用者可依法申請查詢、更正、停止利用或刪除資料。</p>
            <h3 className="font-medium">五、其他</h3>
            <p>目前尚未提供自行刪除帳號功能；相關申請須透過專案團隊正式聯絡方式提出。政策可能因功能或法令更新，版本為 2026 年 12 月 7 日草案，待專案負責人及法律諮詢確認。</p>
          </section>
          <button type="button" className="w-full rounded-xl border border-line py-2 font-medium" onClick={() => setShowTerms(false)}>關閉</button>
        </div>
      </Sheet>
    </main>
  );
}
