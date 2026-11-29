"use client";

import { resetDemo } from "@/lib/store";

export function DemoBanner() {
  return (
    <div className="fixed inset-x-0 top-0 z-40 mx-auto flex h-7 max-w-[480px] items-center justify-center gap-2 bg-zinc-900 px-3 text-xs text-white">
      <span>試作版：登入為真實帳號，行程為假資料</span>
      <span className="text-zinc-500">·</span>
      <button
        className="underline underline-offset-2"
        onClick={() => {
          if (confirm("要把行程假資料還原成初始狀態嗎？（不會登出）")) resetDemo();
        }}
      >
        重設
      </button>
    </div>
  );
}
