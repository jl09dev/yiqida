"use client";

import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, Marker } from "leaflet";
import { useEffect, useRef } from "react";
import { NCCU_COORD } from "@/lib/data/types";
import { TILE_ATTRIBUTION, TILE_URL } from "./MapView";
import { addLocateControl } from "./B/locate";

/** 開團用：在地圖上點一下設定下車位置，圓點可拖曳微調 */
export function MapPicker({ value, onChange }: { value: [number, number] | null; onChange: (coord: [number, number]) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const change = useRef(onChange);
  const stopLocate = useRef<(() => void) | null>(null);
  const lat = value?.[0];
  const lng = value?.[1];

  useEffect(() => {
    change.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;

      if (!map.current) {
        map.current = L.map(el.current, { zoomControl: false }).setView(NCCU_COORD, 12);
        L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map.current);
        L.control.zoom({ position: "bottomright" }).addTo(map.current);
        map.current.on("click", (e) => change.current([e.latlng.lat, e.latlng.lng]));
        stopLocate.current = addLocateControl(L, map.current, "topright");
      }

      if (lat === undefined || lng === undefined) return;
      if (!marker.current) {
        marker.current = L.marker([lat, lng], {
          draggable: true,
          icon: L.divIcon({ className: "", html: '<div class="map-dot is-selected"></div>', iconSize: [0, 0] }),
        }).addTo(map.current);
        marker.current.on("dragend", () => {
          const p = marker.current!.getLatLng();
          change.current([p.lat, p.lng]);
        });
      } else {
        marker.current.setLatLng([lat, lng]);
      }
      if (!map.current.getBounds().pad(-0.2).contains([lat, lng])) map.current.setView([lat, lng], Math.max(map.current.getZoom(), 15));
    })();
    return () => {
      cancelled = true;
    };
  }, [lat, lng]);

  useEffect(
    () => () => {
      stopLocate.current?.();
      stopLocate.current = null;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    },
    [],
  );

  return <div ref={el} className="isolate h-56 w-full overflow-hidden rounded-xl border border-line bg-zinc-100" aria-label="點選下車位置" />;
}
