import Link from "next/link";

export default function TermsPage() {
  return (
    <main className="space-y-5 p-5">
      <h1 className="text-xl font-bold">使用條款</h1>
      <p className="text-sm text-muted">草稿，待學校法律諮詢確認</p>
      <section className="space-y-2">
        <h2 className="font-semibold">服務範圍</h2>
        <p>一起搭提供計程車共乘媒合。叫車與費用分攤由同行者自行安排，平台不叫車，也不代收代付。</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">搭乘與問題回報</h2>
        <p>平台不保證搭乘安全。同行者應自行確認集合地點、車輛與搭乘安排。遇到共乘問題可在行程中提出回報。</p>
      </section>
      <Link href="/privacy" className="underline">查看隱私權政策</Link>
    </main>
  );
}
