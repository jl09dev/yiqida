"use client";

/**
 * 開團用的地點搜尋與反查（擁有者：B），使用 OpenStreetMap Nominatim 免費服務。
 * 使用規定：每秒最多 1 次、不可邊打字邊查。所以只在按「搜尋」或點地圖時呼叫，並在這裡統一限速。
 * 試辦人數變多時要改用有正式額度的地圖服務。
 */

import type { Coord, Result } from "@/lib/data/types";

const BASE = "https://nominatim.openstreetmap.org";
/** 台北附近（左經度、上緯度、右經度、下緯度） */
const TAIPEI_VIEWBOX = "121.40,25.21,121.70,24.93";
const MAX_NAME = 30;
const NOT_FOUND = "找不到這個地點，請直接在地圖上點選";

export interface PlaceResult {
  name: string;
  /** 補充說明用的地址 */
  address: string;
  coord: Coord;
}

interface NominatimPlace {
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
}

let lastRequest = 0;

/** 兩次查詢至少間隔 1.1 秒 */
async function request(path: string, params: Record<string, string>): Promise<unknown> {
  const wait = lastRequest + 1100 - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequest = Date.now();
  const query = new URLSearchParams({ format: "jsonv2", "accept-language": "zh-TW", ...params });
  const res = await fetch(`${BASE}/${path}?${query}`);
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  return res.json();
}

function toPlace(raw: NominatimPlace): PlaceResult | null {
  const lat = Number(raw.lat);
  const lng = Number(raw.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  // display_name 例如「臺北市立動物園, 新光路二段, 木柵, 文山區, 臺北市, 116, 臺灣」
  const parts = (raw.display_name ?? "").split(",").map((p) => p.trim()).filter((p) => p && p !== "臺灣" && !/^\d+$/.test(p));
  const name = (raw.name?.trim() || parts[0] || "").slice(0, MAX_NAME);
  if (!name) return null;
  return { name, address: parts.filter((p) => p !== name).slice(0, 3).join("、"), coord: [lat, lng] };
}

/** 依名稱或地址搜尋台北附近的地點，最多 5 筆 */
export async function searchPlaces(text: string): Promise<Result<{ places: PlaceResult[] }>> {
  const q = text.trim();
  if (!q) return { ok: false, reason: "請先輸入目的地" };
  try {
    const data = await request("search", { q, limit: "5", countrycodes: "tw", viewbox: TAIPEI_VIEWBOX, bounded: "1" });
    const places = (Array.isArray(data) ? (data as NominatimPlace[]) : []).map(toPlace).filter((p): p is PlaceResult => p !== null);
    return places.length ? { ok: true, places } : { ok: false, reason: NOT_FOUND };
  } catch {
    return { ok: false, reason: NOT_FOUND };
  }
}

/**
 * 由座標反查地名；查不到回傳 null。
 * zoom 17＝路名或街區。zoom 18 會回傳最近的小地點（例如便利商店、警衛室），不適合當目的地名稱。
 */
export async function placeNameAt([lat, lng]: Coord): Promise<string | null> {
  try {
    const data = await request("reverse", { lat: String(lat), lon: String(lng), zoom: "17" });
    return toPlace(data as NominatimPlace)?.name ?? null;
  } catch {
    return null;
  }
}
