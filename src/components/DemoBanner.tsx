"use client";

import { useRouter } from "next/navigation";
import { resetDemo } from "@/lib/store";

export function DemoBanner() {
  const router = useRouter();
  return (
    <div className="fixed inset-x-0 top-0 z-40 mx-auto flex h-7 max-w-[480px] items-center justify-center gap-2 bg-zinc-900 px-3 text-xs text-white">
      <span>Demo 版：資料為假資料</span>
      <span className="text-zinc-500">·</span>
      <button
        className="underline underline-offset-2"
        onClick={() => {
          if (confirm("要把 Demo 資料還原成初始狀態並登出嗎？")) {
            resetDemo();
            router.push("/login");
          }
        }}
      >
        重設資料
      </button>
    </div>
  );
}
