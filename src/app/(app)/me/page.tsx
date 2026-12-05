"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RouteMap } from "@/components/D/RouteMap";
import { getRatingSummaries } from "@/lib/data/ratings";
import { listRoutePoints } from "@/lib/data/ride";
import { TripList, TripRow } from "@/components/Trip";
import { Empty, Splash, VerifiedBadge, cx } from "@/components/ui";
import { signOut, useAuth } from "@/lib/data/auth";
import { useData, useNow } from "@/lib/data/hooks";
import { listMyTrips, pendingReviewTrips } from "@/lib/data/reviews";
import type { TripView } from "@/lib/data/types";

export default function MyTripsPage() {
  const now = useNow();
  const router = useRouter();
  const auth = useAuth();
  const [tab, setTab] = useState<"active" | "history">("active");
  const mineData = useData(() => listMyTrips(), []);
  const userId = auth.status === "signedIn" ? auth.profile.id : null;
  const rating = useData(() => userId ? getRatingSummaries([userId]) : Promise.resolve({ ok: true, summaries: [] }), [userId]);
  const summary = rating.data?.summaries[0];
  const [routeId, setRouteId] = useState<string | null>(null);
  const pendingData = useData(() => pendingReviewTrips(), []);

  const loadError = mineData.error ?? pendingData.error;
  if (loadError) return <div className="p-4"><Empty>{loadError}</Empty></div>;
  if (!now || auth.status !== "signedIn" || !mineData.data || !pendingData.data) return <Splash />;
  const me = auth.profile;

  const mine = mineData.data.trips;
  const expired = (trip: TripView) => trip.status === "recruiting" && Date.parse(trip.departAt) < now;
  // 過期仍保留在進行中，排在最後；pending 只連到明細，不能進聊天室。
  const active = mine
    .filter((t) => (t.myStatus === "joined" && ["recruiting", "closed", "departed"].includes(t.status)) || (t.myStatus === "pending" && expired(t)))
    .sort((a, b) => Number(expired(a)) - Number(expired(b)) || a.departAt.localeCompare(b.departAt));
  const history = mine.filter((t) => !active.includes(t) && t.myStatus !== "pending" && t.myStatus !== "rejected");
  const pending = pendingData.data.trips;
  const list = tab === "active" ? active : history;

  return (
    <div className="flex flex-col">
      <header className="sticky top-(--banner-h) z-20 border-b border-line bg-white px-4 pt-4">
        <h1 className="text-xl font-bold">我的行程</h1>
        <div className="mt-3 flex">
          {(
            [
              ["active", `進行中 ${active.length}`],
              ["history", `歷史 ${history.length}`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={cx("flex-1 border-b-2 pb-2.5 text-sm", tab === k ? "border-ink font-medium text-ink" : "border-transparent text-muted")}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="space-y-4 p-4">
        {pending.length > 0 && (
          <div>
            <p className="mb-2 text-xs text-muted">待互評 {pending.length}</p>
            <TripList>
              {pending.map((t) => (
                <TripRow key={t.id} trip={t} now={now} href={`/trips/${t.id}/review`} note="去互評" />
              ))}
            </TripList>
          </div>
        )}

        {list.length === 0 ? (
          <Empty>
            {tab === "active" ? "目前沒有進行中的行程" : "還沒有歷史行程"}
            {tab === "active" && (
              <>
                <br />
                <Link href="/" className="mt-2 inline-block font-medium text-ink underline underline-offset-4">
                  去找團
                </Link>
              </>
            )}
          </Empty>
        ) : (
          <TripList>
            {list.map((trip) => (
              <div key={trip.id}>
                <TripRow
                  trip={trip}
                  now={now}
                  showStatus
                  note={trip.myStatus === "pending" && expired(trip) ? "申請未成立" : trip.myStatus === "left" ? "你已退出" : trip.myStatus === "no_show" ? "你未到場" : undefined}
                  href={
                    trip.myStatus === "left" || trip.myStatus === "pending" ? `/trips/${trip.id}` : trip.status === "completed" ? `/trips/${trip.id}/review` : `/trips/${trip.id}/chat`
                  }
                />
                {trip.status === "departed" && trip.myStatus === "joined" && (
                  <Link className="block px-3 pb-3 text-sm underline" href={`/trips/${trip.id}/ride`}>查看即時路線</Link>
                )}
                {trip.status === "completed" && (trip.myStatus === "completed" || trip.myStatus === "joined" || trip.myStatus === "no_show") && (
                  <div className="space-y-2 px-3 pb-3">
                    <button type="button" className="text-sm underline" aria-expanded={routeId === trip.id} onClick={() => setRouteId(routeId === trip.id ? null : trip.id)}>
                      {routeId === trip.id ? "收起歷史路線" : "查看歷史路線"}
                    </button>
                    {routeId === trip.id && <HistoryRoute key={trip.id} tripId={trip.id} />}
                  </div>
                )}
              </div>
            ))}
          </TripList>
        )}

        <div className="flex items-center gap-3 pt-4">
          <div className="min-w-0 flex-1">
            <div className="font-medium">
              {me.nickname} <span className="text-xs font-normal text-muted">{me.gender === "male" ? "男" : "女"}</span>
            </div>
            <div className="truncate text-xs text-muted">{me.email}</div>
            <VerifiedBadge />
            <div className="mt-1 text-sm">
              我的平均評分
              <span className="ml-2 text-muted">
                {rating.error ?? (rating.loading ? "讀取中…" : summary?.avgScore == null ? "尚無評分" : `${summary.avgScore.toFixed(1)} 分（${summary.ratingCount} 次）`)}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-stretch gap-1.5">
            {/* A 新增（Allison 授權）：設定／變更登入密碼 */}
            <Link href="/password" className="rounded-lg border border-line bg-white px-3 py-1.5 text-center text-sm text-muted">
              {me.hasPassword ? "變更密碼" : "設定密碼"}
            </Link>
            <button
              className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm text-muted"
              onClick={async () => {
                await signOut();
                router.replace("/login");
              }}
            >
              登出
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function HistoryRoute({ tripId }: { tripId: string }) {
  const { data, error, loading } = useData(() => listRoutePoints(tripId), [tripId]);
  if (error || loading || !data?.points.length) {
    return <Empty>{error ?? (loading ? "讀取路線中…" : "這趟沒有路線紀錄")}</Empty>;
  }
  return <RouteMap points={data.points} />;
}
