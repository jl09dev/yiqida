import Link from "next/link";

const sectionClass = "space-y-2";
const headingClass = "text-base font-semibold";
const listClass = "list-disc space-y-1.5 pl-5";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-7 px-5 py-8 text-[15px] leading-7 text-ink">
      <header className="space-y-2">
        <p className="text-sm text-muted">一起搭</p>
        <h1 className="text-2xl font-bold">隱私權政策</h1>
        <p className="text-sm text-muted">草案，待專案負責人及法律諮詢確認</p>
      </header>
      <section className={sectionClass}><h2 className={headingClass}>一、適用範圍</h2><p>一起搭由政大學生課程專案團隊開發與管理，提供校園計程車共乘媒合服務。本政策說明團隊如何蒐集、處理、利用及保護使用者的個人資料。一起搭並非校方官方叫車服務。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>二、個人資料蒐集與使用目的</h2><p>為提供帳戶驗證、共乘媒合、行程協調、使用品質管理及試辦成效評估，本平台依使用者所使用的功能蒐集下列資料：</p><ul className={listClass}><li>帳戶資料：政大電子郵件信箱、使用者識別碼、暱稱、性別及條款同意紀錄。</li><li>行程資料：上下車地點、出發時間、同行條件、行程備註、加入申請及搭乘紀錄。</li><li>互動資料：團內聊天訊息、互評紀錄、信用事件及問題回報。</li><li>定位資料：到場確認所需位置，以及經主揪同意分享的行程位置與路線。</li><li>技術資料：登入工作階段、未讀提示等必要的瀏覽器儲存資料及服務運作所需的連線資訊。</li></ul><p>上述資料僅於提供服務、維護資訊安全、處理使用爭議及評估試辦成果等必要範圍內使用。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>三、個人資料的利用與分享</h2><p>其他使用者僅能依照系統功能及權限查看必要資訊，例如行程資訊、暱稱及平均評分。</p><p>團內聊天內容僅限具有該團聊天權限的成員存取。問題回報由回報者及授權管理者依權限存取，管理者的內部處理決定不向一般回報者公開。</p><p>本平台使用下列第三方服務：</p><ul className={listClass}><li>Supabase：身分驗證、資料庫及即時通訊。</li><li>Vercel：網站部署及運作。</li><li>Google Gmail：驗證郵件寄送（依實際部署設定）。</li><li>OpenStreetMap／Nominatim：地圖顯示及地名搜尋。</li></ul><p>相關資料可能於臺灣或上述服務供應商實際處理資料的境外地區，以電子方式儲存、處理或傳輸。</p><p>除提供服務所需、依法應提供或其他具有合法依據的情況外，本平台不任意將個人資料提供給無關第三人，也不以出售個人資料為營運目的。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>四、定位資訊與行程路線</h2><ol className="list-decimal space-y-3 pl-5"><li><p className="font-medium">到場確認</p><p>當使用者點擊「我到了」並授權瀏覽器取得位置時，系統將判斷使用者是否位於指定上車點 150 公尺範圍內。此功能僅保存到場確認結果、時間及確認方式，不另行保存此次原始定位座標。</p><p>若使用者拒絕定位授權或定位失敗，可由主揪確認本人到場後進行手動確認。</p></li><li><p className="font-medium">行程中的位置分享</p><p>行程開始後，僅主揪可在主動同意的情況下啟用位置分享。當行程中頁面保持開啟時，系統約每 15 秒取得並上傳一次主揪位置，供具有權限的團員查看即時位置及歷史路線，授權管理者亦可依資料權限存取。</p></li><li><p className="font-medium">停止定位</p><p>主揪可停止分享位置或撤回瀏覽器定位權限。行程完成後停止位置蒐集；當頁面切換至背景或裝置鎖定時，定位可能暫停，造成路線紀錄中斷。</p><p>停止位置分享不會立即刪除先前已保存的路線。</p></li></ol></section>
      <section className={sectionClass}><h2 className={headingClass}>五、資料保存期限</h2><p>個人資料僅於提供服務、維護安全、處理爭議或履行法定義務所需期間內保存。</p><p>目前規劃的資料保存期限如下：</p><ul className={listClass}><li>聊天訊息及行程路線：行程結束後 90 天。</li><li>問題回報及處理紀錄：一年。</li><li>帳戶、行程及互評紀錄：原則上保存至帳號刪除。</li></ul><p>上述期限及自動清除機制仍待團隊確認與實作，尚非已啟用的自動刪除承諾。依法須保留的資料，得於必要期間內繼續保存。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>六、個人資料安全</h2><p>平台透過身分驗證、資料庫存取權限及角色限制等方式，降低個人資料遭未經授權存取、修改或揭露的風險。</p><p>使用者應妥善保管登入憑證，不應於聊天訊息、行程備註或問題回報中提供非必要的個人敏感資訊。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>七、使用者的個人資料權利</h2><p>使用者得依個人資料保護法行使下列權利：</p><ul className={listClass}><li>查詢或請求閱覽個人資料。</li><li>請求製給個人資料複製本。</li><li>請求補充或更正個人資料。</li><li>請求停止蒐集、處理或利用個人資料。</li><li>請求刪除個人資料。</li></ul><p>目前平台尚未提供自行刪除帳號功能。相關申請須由專案團隊透過正式聯絡管道受理，並於確認申請者身分後依法處理。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>八、不提供個人資料的影響</h2><p>若使用者未提供完成註冊所需的政大信箱、暱稱、性別或其他必要資料，將無法完成帳戶設定或使用共乘媒合服務。</p><p>拒絕定位授權不影響基本媒合功能，但須透過主揪手動確認實際到場，或無法使用行程中的即時位置分享功能。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>九、隱私權政策的修改</h2><p>本平台得因應功能調整、資料處理方式或法令變更更新本政策。重大變更應以適當方式通知使用者，依法需要重新取得同意時，應另行取得同意。</p></section>
      <section className={sectionClass}><h2 className={headingClass}>十、聯絡方式</h2><p>如對本政策、個人資料使用方式或資料權利行使有任何疑問，可透過專案團隊公布的正式聯絡方式提出申請。</p><p>聯絡方式：待專案負責人確認。</p></section>
      <footer className="space-y-3 border-t border-line pt-5 text-sm text-muted"><p>版本：2026 年 12 月 7 日草案，待專案負責人及法律諮詢確認。</p><nav aria-label="政策頁面導覽" className="flex flex-wrap gap-x-4 gap-y-2"><Link href="/" className="underline underline-offset-4">返回首頁</Link><Link href="/terms" className="underline underline-offset-4">查看使用條款</Link></nav></footer>
    </main>
  );
}
