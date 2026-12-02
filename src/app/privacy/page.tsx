import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="space-y-5 p-5">
      <h1 className="text-xl font-bold">隱私權政策</h1>
      <p className="text-sm text-muted">草稿，待學校法律諮詢確認</p>
      <section className="space-y-2">
        <h2 className="font-semibold">蒐集的資料與用途</h2>
        <p>平台蒐集政大信箱、暱稱、性別、條款同意紀錄，以及行程、聊天、互評、信用紀錄與問題回報資料，用於帳戶驗證、共乘媒合及處理爭議。</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">保存期限</h2>
        <p>擬定的保存期限為行程結束後 90 天刪除聊天室訊息，問題回報保存一年，行程及評分紀錄保存至帳號刪除。實際期限待確認。</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">刪除帳號與資料</h2>
        <p>刪除帳號的申請方式待確認。擬定做法為移除信箱與暱稱等個人資料，並將保留的訊息與評分匿名化。</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">定位資料</h2>
        <p>你按下「我到了」時，平台會用一次定位判斷你與上車點的距離，只保存到場結果與時間。</p>
        <p>行程出發後，主揪同意分享且開著行程中頁面時，平台每 15 秒取得一次主揪位置，供團員查看即時位置與歷史路線。只有該團成員與管理者可讀取路線點。</p>
        <p>行程完成後停止收集，路線點依目前規劃於完成後 90 天刪除。切到背景或鎖定螢幕會暫停分享，路線可能有斷點。</p>
      </section>
      <Link href="/terms" className="underline">查看使用條款</Link>
    </main>
  );
}
