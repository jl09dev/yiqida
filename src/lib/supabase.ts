import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** 環境變數還沒填時為 null，畫面會提示尚未設定 */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
