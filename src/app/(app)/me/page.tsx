"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TripList, TripRow } from "@/components/Trip";
import { Empty, Splash, VerifiedBadge, cx } from "@/components/ui";
import { signOut, useAuth } from "@/lib/data/auth";
import { useData, useNow } from "@/lib/data/hooks";
import { listMyTrips, pendingReviewTrips } from "@/lib/data/reviews";

export default function MyTripsPage() {
  const now = useNow();
  const router = useRouter();
  const auth = useAuth();
  const [tab, setTab] = useState<"active" | "history">("active");
  const mineData = useData(() => listMyTrips(), []);
  const pendingData = useData(() => pendingReviewTrips(), []);

  const loadError = mineData.error ?? pendingData.error;
  if (loadError) return <div className="p-4"><Empty>{loadError}</Empty></div>;
  if (!now || auth.status !== "signedIn" || !mineData.data || !pendingData.data) return <Splash />;
  const me = auth.profile;

  const mine = mineData.data.trips;
  const active = mine
    .filter((t) => t.myStatus === "joined" && ["recruiting", "closed", "departed"].includes(t.status))
    .sort((a, b) => a.departAt.localeCompare(b.departAt));
  const history = mine.filter((t) => !active.includes(t));
  const pending = pendingData.data.trips;
  const list = tab === "active" ? active : history;

  return (
    <div className="flex flex-col">
      <header className="sticky top-7 z-20 border-b border-line bg-white px-4 pt-4">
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
              <TripRow
                key={trip.id}
                trip={trip}
                now={now}
                showStatus
                note={trip.myStatus === "left" ? "你已退出" : trip.myStatus === "no_show" ? "你未到場" : undefined}
                href={
                  trip.myStatus === "left" ? `/trips/${trip.id}` : trip.status === "completed" ? `/trips/${trip.id}/review` : `/trips/${trip.id}/chat`
                }
              />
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
          </div>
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
  );
}
