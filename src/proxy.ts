import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/** Next.js 16 的 proxy（舊名 middleware）：每次換頁前更新 Supabase 登入工作階段 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // 靜態檔案與圖片不需要經過登入檢查
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
