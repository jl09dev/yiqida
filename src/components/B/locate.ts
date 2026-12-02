"use client";

/**
 * 地圖上的「定位我」按鈕與藍點（擁有者：B；D 的行程中頁面可重用）。
 * - 按下按鈕才向瀏覽器要定位，不會一進頁面就跳權限視窗。
 * - 之後用 watchPosition 持續更新藍點；呼叫回傳的函式（離開頁面時）停止。
 * - 位置只顯示在自己的畫面上，不上傳。
 *
 * 用法（在建立 Leaflet 地圖之後）：
 *   const stop = addLocateControl(L, map, "bottomleft");
 *   // 卸載時：stop(); map.remove();
 */

import type { Circle, CircleMarker, ControlPosition, Map as LeafletMap } from "leaflet";
import { toast } from "@/components/ui";

type Leaflet = typeof import("leaflet");

const BLUE = "#2563eb";
const LABEL = "定位我";

/** offset：按鈕離地圖邊緣的距離（px），用來避開疊在地圖上的其他元件 */
export function addLocateControl(L: Leaflet, map: LeafletMap, position: ControlPosition = "topright", offset?: number): () => void {
  let watchId: number | null = null;
  let dot: CircleMarker | null = null;
  let ring: Circle | null = null;
  let centered = false;

  const container = L.DomUtil.create("div", "leaflet-control");
  if (offset !== undefined) container.style[position.startsWith("top") ? "marginTop" : "marginBottom"] = `${offset}px`;
  const button = L.DomUtil.create("button", "", container) as HTMLButtonElement;
  button.type = "button";
  button.setAttribute("aria-label", LABEL);
  button.className = "flex h-9 items-center gap-1 rounded-full bg-white px-3 text-sm text-ink shadow-md active:bg-zinc-100";
  setLabel(LABEL);
  // 按鈕的點擊不要變成「點地圖」（開團頁點地圖會放圖釘）
  L.DomEvent.disableClickPropagation(container);
  L.DomEvent.on(button, "click", start);

  const control = new L.Control({ position });
  control.onAdd = () => container;
  control.addTo(map);

  function setLabel(text: string) {
    button.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';
    button.append(text);
  }

  function start() {
    // 已在定位中：再按一次就回到自己的位置
    if (watchId !== null) {
      if (dot) map.setView(dot.getLatLng(), Math.max(map.getZoom(), 16));
      return;
    }
    if (!("geolocation" in navigator)) {
      toast("這個瀏覽器不支援定位");
      return;
    }
    setLabel("定位中…");
    centered = false;
    watchId = navigator.geolocation.watchPosition(show, fail, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 });
  }

  function show(pos: GeolocationPosition) {
    const at: [number, number] = [pos.coords.latitude, pos.coords.longitude];
    const accuracy = pos.coords.accuracy;
    if (!dot || !ring) {
      ring = L.circle(at, { radius: accuracy, color: BLUE, weight: 1, opacity: 0.35, fillColor: BLUE, fillOpacity: 0.12, interactive: false }).addTo(map);
      dot = L.circleMarker(at, { radius: 7, color: "#fff", weight: 2, fillColor: BLUE, fillOpacity: 1, interactive: false }).addTo(map);
    } else {
      ring.setLatLng(at).setRadius(accuracy);
      dot.setLatLng(at);
    }
    if (!centered) {
      centered = true;
      setLabel(LABEL);
      map.setView(at, Math.max(map.getZoom(), 16));
    }
  }

  function fail(err: GeolocationPositionError) {
    // 已經有位置時，偶爾的逾時不打擾使用者，繼續等下一次更新
    if (err.code !== err.PERMISSION_DENIED && dot) return;
    stopWatching();
    setLabel(LABEL);
    toast(err.code === err.PERMISSION_DENIED ? "沒有定位權限，無法顯示你的位置" : "暫時無法取得你的位置，請稍後再試");
  }

  function stopWatching() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }

  return () => {
    stopWatching();
    L.DomEvent.off(button, "click", start);
    dot?.remove();
    ring?.remove();
    control.remove();
  };
}
