import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 瀏覽器端的 Supabase 連線。只給 `src/lib/data/` 使用，頁面不要直接呼叫。
 * 登入工作階段存在 cookie，伺服器端（server.ts、proxy）也讀得到。
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let client: SupabaseClient | null = null;

/** 環境變數還沒填時回傳 null，呼叫端要提示「尚未設定 Supabase」 */
export function getSupabase(): SupabaseClient | null {
  if (!url || !key) return null;
  if (!client) client = createBrowserClient(url, key);
  return client;
}
