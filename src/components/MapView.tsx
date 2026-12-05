"use client";

import "leaflet/dist/leaflet.css";
import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import { useEffect, useRef } from "react";
import { NCCU_COORD } from "@/lib/data/types";
import { addLocateControl } from "./B/locate";

export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export interface MapMarker {
  key: string;
  label: string;
  coord: [number, number];
  count: number;
}

/** 目的地地圖：每個目的地一個圓點，多團時圓點內顯示團數 */
export function MapView({
  markers,
  selected,
  onSelect,
  onBackground,
}: {
  markers: MapMarker[];
  selected: string | null;
  onSelect: (key: string) => void;
  onBackground: () => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const pins = useRef(new Map<string, Marker>());
  const stopLocate = useRef<(() => void) | null>(null);
  const handlers = useRef({ onSelect, onBackground });
  const selectedRef = useRef(selected);
  const signature = JSON.stringify(markers);

  useEffect(() => {
    handlers.current = { onSelect, onBackground };
  }, [onSelect, onBackground]);

  function highlight(key: string | null) {
    pins.current.forEach((m, k) => m.getElement()?.firstElementChild?.classList.toggle("is-selected", k === key));
    const m = key ? pins.current.get(key) : undefined;
    // 讓選到的圓點留在卡片上方看得到的位置
    if (m && map.current) map.current.panInside(m.getLatLng(), { paddingTopLeft: [40, 140], paddingBottomRight: [40, 330] });
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;

      if (!map.current) {
        map.current = L.map(el.current, { zoomControl: false }).setView(NCCU_COORD, 12);
        L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map.current);
        map.current.on("click", () => handlers.current.onBackground());
        layer.current = L.layerGroup().addTo(map.current);
        // 左下角，高度和右下的「開團」按鈕對齊，避開上方篩選列與下方團數提示
        stopLocate.current = addLocateControl(L, map.current, "bottomleft", 64);
      }

      const group = layer.current!;
      group.clearLayers();
      pins.current.clear();
      const list: MapMarker[] = JSON.parse(signature);

      L.marker(NCCU_COORD, {
        icon: L.divIcon({ className: "", html: '<div class="map-pin is-home"><span>政大</span></div>', iconSize: [0, 0] }),
        interactive: false,
        keyboard: false,
      }).addTo(group);

      for (const m of list) {
        const dot = document.createElement("div");
        dot.className = "map-dot";
        if (m.count > 1) dot.textContent = String(m.count);
        const marker = L.marker(m.coord, { icon: L.divIcon({ className: "", html: dot, iconSize: [0, 0] }), title: `${m.label}（${m.count} 團）` })
          .on("click", (e) => {
            L.DomEvent.stopPropagation(e);
            handlers.current.onSelect(m.key);
          })
          .addTo(group);
        pins.current.set(m.key, marker);
      }

      const points = [NCCU_COORD, ...list.map((m) => m.coord)];
      map.current.fitBounds(L.latLngBounds(points), { paddingTopLeft: [40, 140], paddingBottomRight: [40, 60], maxZoom: 14, animate: false });
      highlight(selectedRef.current);
    })();
    return () => {
      cancelled = true;
    };
  }, [signature]);

  useEffect(() => {
    selectedRef.current = selected;
    highlight(selected);
  }, [selected]);

  useEffect(
    () => () => {
      stopLocate.current?.();
      stopLocate.current = null;
      map.current?.remove();
      map.current = null;
      layer.current = null;
    },
    [],
  );

  return <div ref={el} className="isolate h-full w-full bg-zinc-100" aria-label="目的地地圖" />;
}
