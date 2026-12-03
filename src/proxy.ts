import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/** Next.js 16 的 proxy（舊名 middleware）：每次換頁前更新 Supabase 登入工作階段 */
export async function proxy(request: NextRequest) {
  // 只略過具體的公開 metadata 路由；其他頁面的工作階段處理維持原樣。
  if (/^\/(?:manifest\.webmanifest|icon\/(?:192|512)|apple-icon|opengraph-image)$/.test(request.nextUrl.pathname)) {
    return NextResponse.next();
  }
  return updateSession(request);
}

export const config = {
  // 靜態檔案與圖片不需要經過登入檢查
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
