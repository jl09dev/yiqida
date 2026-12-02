"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";
import { addLocateControl } from "@/components/B/locate";
import { TILE_ATTRIBUTION, TILE_URL } from "@/components/MapView";
import { NCCU_COORD, type TripRoutePoint } from "@/lib/data/types";

export function RouteMap({ points, live = false }: { points: TripRoutePoint[]; live?: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const framed = useRef(false);

  useEffect(() => {
    let active = true;
    let stopLocating: (() => void) | undefined;
    void import("leaflet").then(({ default: L }) => {
      if (!active || !container.current) return;
      const view = L.map(container.current).setView(NCCU_COORD, 14);
      map.current = view;
      L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(view);
      if (live) stopLocating = addLocateControl(L, view);
    });
    return () => {
      active = false;
      stopLocating?.();
      map.current?.remove();
      map.current = null;
      framed.current = false;
    };
  }, [live]);

  useEffect(() => {
    let active = true;
    let clearLayers: (() => void) | undefined;
    void import("leaflet").then(({ default: L }) => {
      const view = map.current;
      if (!active || !view) return;
      const layer = L.layerGroup().addTo(view);
      clearLayers = () => layer.remove();
      const coords = points.map(({ latitude, longitude }) => L.latLng(latitude, longitude));
      const last = coords.at(-1);
      if (!last) return;
      const segments = coords.reduce<ReturnType<typeof L.latLng>[][]>((all, coord, i) => {
        const previous = points[i - 1];
        if (!previous || Date.parse(points[i].recordedAt) - Date.parse(previous.recordedAt) > 45_000) all.push([]);
        all.at(-1)?.push(coord);
        return all;
      }, []);
      segments.forEach((segment) => {
        if (segment.length === 1) L.circleMarker(segment[0], { radius: 4 }).addTo(layer);
        else L.polyline(segment).addTo(layer);
      });
      if (live) {
        const car = document.createElement("span");
        car.textContent = "🚕";
        L.marker(last, { icon: L.divIcon({ html: car, className: "text-2xl", iconSize: [28, 28] }), title: "主揪目前位置" }).addTo(layer);
      }
      // 新定位點不要干擾使用者查看自己的位置或手動移動地圖。
      if (!live || !framed.current) {
        view.fitBounds(L.latLngBounds(coords), { maxZoom: 16, padding: [24, 24], animate: false });
        framed.current = true;
      }
    });
    return () => {
      active = false;
      clearLayers?.();
    };
  }, [points, live]);

  return <div ref={container} className="isolate h-72 w-full overflow-hidden rounded-xl bg-zinc-100" aria-label={live ? "行程即時路線" : "歷史路線地圖"} />;
}
