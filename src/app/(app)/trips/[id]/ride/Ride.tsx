"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { RouteMap } from "@/components/D/RouteMap";
import { Button, Empty, Splash, TopBar } from "@/components/ui";
import { useData, useNow } from "@/lib/data/hooks";
import { getRideTrip, listRoutePoints, recordRoutePoint, subscribeRoute } from "@/lib/data/ride";
import type { TripRoutePoint } from "@/lib/data/types";

const noPoints = { ok: true as const, points: [] as TripRoutePoint[] };

export default function Ride() {
  const { id } = useParams<{ id: string }>();
  return <RideContent key={id} id={id} />;
}

function RideContent({ id }: { id: string }) {
  const now = useNow();
  const { data, error, reload } = useData(() => getRideTrip(id), [id]);
  const trip = data?.trip;
  const live = trip?.status === "departed" && trip.myStatus === "joined";
  const host = live && trip.myRole === "host";
  const [consentedTrip, setConsentedTrip] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const sharing = host && consentedTrip === id;
  const route = useData(() => live ? listRoutePoints(id) : Promise.resolve(noPoints), [id, live]);
  const reloadRoute = route.reload;

  useEffect(() => {
    if (!live) return;
    const unsubscribe = subscribeRoute(id, reloadRoute);
    const refresh = window.setInterval(() => { reload(); reloadRoute(); }, 15_000);
    return () => { unsubscribe(); window.clearInterval(refresh); };
  }, [id, live, reload, reloadRoute]);

  useEffect(() => {
    if (!sharing) return;
    let active = true;
    let pending = false;
    const share = () => {
      if (document.visibilityState !== "visible" || pending) return;
      if (!navigator.geolocation) {
        setLocationError("此瀏覽器無法取得位置");
        return;
      }
      pending = true;
      navigator.geolocation.getCurrentPosition(async ({ coords }) => {
        if (active && document.visibilityState === "visible") {
          const result = await recordRoutePoint(id, coords.latitude, coords.longitude);
          if (active) {
            setLocationError(result.ok ? null : result.reason);
            if (result.ok) reloadRoute();
            else reload();
          }
        }
        pending = false;
      }, () => {
        pending = false;
        if (active) setLocationError("無法取得位置，請確認瀏覽器定位權限");
      }, { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 });
    };
    const timer = window.setInterval(share, 15_000);
    share();
    return () => { active = false; window.clearInterval(timer); };
  }, [id, sharing, reload, reloadRoute]);

  if (!data && !error) return <Splash />;
  const points = route.data?.points ?? noPoints.points;
  const last = points.at(-1);
  const minutes = last && now ? Math.max(0, Math.floor((now - Date.parse(last.recordedAt)) / 60_000)) : null;

  return (
    <>
      <TopBar title="行程中" back={trip?.status === "completed" ? "/me" : `/trips/${id}/chat`} />
      <div className="space-y-4 p-4">
        {error || !live ? <Empty>{error ?? (trip?.status === "completed" ? "行程已完成，可在我的行程查看歷史路線" : "只有已出發的團內成員可以查看即時路線")}</Empty> : (
          <>
            {host && (
              <div className="space-y-2">
                <p>出發後每 15 秒分享你的位置給團員，完成行程後停止。</p>
                <p className="text-sm text-muted">請保持此頁開啟。切到背景或鎖定螢幕會暫停分享。</p>
                <Button onClick={() => { setLocationError(null); setConsentedTrip(sharing ? null : id); }}>
                  {sharing ? "停止分享位置" : "同意並分享位置"}
                </Button>
                {locationError && <p role="status">{locationError}</p>}
              </div>
            )}
            <RouteMap points={points} live />
            <p className="text-sm text-muted" role="status">{route.error ?? (minutes === null ? "等待主揪分享位置" : `最後更新 ${minutes} 分鐘前`)}</p>
          </>
        )}
      </div>
    </>
  );
}
