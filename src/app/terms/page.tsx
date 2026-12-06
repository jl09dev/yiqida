import Link from "next/link";

const sectionClass = "space-y-2";
const headingClass = "text-base font-semibold";

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-7 px-5 py-8 text-[15px] leading-7 text-ink">
      <header className="space-y-2"><p className="text-sm text-muted">一起搭</p><h1 className="text-2xl font-bold">使用條款</h1><p className="text-sm text-muted">草案，待專案負責人及法律諮詢確認</p></header>
      <section className={sectionClass}><h2 className={headingClass}>一、服務性質</h2><p>一起搭為學生課程專案開發的計程車共乘媒合平台，不提供計程車運輸、叫車派遣、代收代付或金流服務。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>二、帳戶與使用資格</h2><p>使用者須以符合平台規定的政大電子郵件信箱完成驗證。電子郵件驗證僅代表使用者可使用該信箱，不代表平台已確認其真實身分或在學資格。</p><p>使用者應提供正確且可辨識的暱稱與性別資料，並妥善保管登入憑證，不得冒用他人身分或共用帳戶。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>三、共乘與費用分攤</h2><p>使用者應自行協調集合時間、搭乘安排、叫車方式及車資分攤。平台不參與付款或代為處理款項，費用預設由同行者自行協議以 AA 方式分攤。</p><p>平台不保證每次媒合均成功，也不保證行程一定有足夠成員或車輛。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>四、使用者行為規範</h2><p>使用者不得冒用身分、散布不實資訊、騷擾其他使用者、惡意開團、濫用評分與回報功能，或從事違法及危害他人安全的行為。</p><p>使用者不得利用平台嘗試繞過權限、讀取不屬於自己的資料，或干擾服務正常運作。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>五、退出與未到場</h2><p>使用者如無法依約搭乘，應儘早通知同行者並退出行程。停止招募後退出或未到場，可能依平台規則留下信用紀錄。</p><p>現階段信用紀錄不會自動扣分或停權；如有爭議，管理者得依問題回報及相關紀錄進行處理。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>六、互評及問題回報</h2><p>使用者應根據實際經驗進行評分及回報，不得提供虛假或惡意內容。管理者得依平台規則處理問題回報。</p><p>評分與回報功能受到行程成員身分、行程狀態及其他資料庫權限規則限制。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>七、安全與責任</h2><p>使用者應自行確認同行者、車輛及搭乘安排，注意人身與財物安全。平台無法保證每次媒合均成功或完全安全，但不排除依法應負的責任。</p><p>使用者如遇到緊急或危險情況，應優先尋求現場協助並聯絡適當的緊急服務，不應只依賴平台功能。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>八、服務調整</h2><p>本平台目前為課程專案及試辦服務，可能因測試、維護或功能調整而暫停或變更。重大條款變更應以適當方式通知使用者。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>九、個人資料保護</h2><p>有關個人資料及定位資訊的蒐集與使用，請參閱<Link href="/privacy" className="mx-1 underline underline-offset-4">隱私權政策</Link>。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>十、聯絡方式</h2><p>如對本條款或服務使用有任何疑問，可透過專案團隊公布的正式聯絡方式提出。</p><p>專案團隊正式聯絡方式待確認。</p></section>
      <footer className="space-y-3 border-t border-line pt-5 text-sm text-muted"><p>版本：2026 年 12 月 7 日草案，待專案負責人及法律諮詢確認。</p><nav aria-label="政策頁面導覽" className="flex flex-wrap gap-x-4 gap-y-2"><Link href="/" className="underline underline-offset-4">返回首頁</Link><Link href="/privacy" className="underline underline-offset-4">查看隱私權政策</Link></nav></footer>
    </main>
  );
}
