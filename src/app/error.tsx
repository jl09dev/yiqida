"use client";

import { Button, Card } from "@/components/ui";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-20">
      <Card className="w-full text-center">
        <h1 className="text-xl font-semibold">發生錯誤，請重新整理</h1>
        <p className="mt-3 text-sm text-muted">請稍後重試，或重新整理頁面。</p>
        <Button className="mt-6" onClick={() => retry()}>重試</Button>
      </Card>
    </main>
  );
}
