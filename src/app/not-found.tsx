import Link from "next/link";
import { Card } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-20">
      <Card className="w-full text-center">
        <h1 className="text-xl font-semibold">找不到這個頁面</h1>
        <p className="mt-3 text-sm text-muted">網址可能有誤，或這個頁面已經移除。</p>
        <Link href="/" className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-brand px-5 text-[15px] font-medium text-white">回首頁</Link>
      </Card>
    </main>
  );
}
