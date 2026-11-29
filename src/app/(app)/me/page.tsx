"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TripList, TripRow } from "@/components/Trip";
import { Empty, Splash, VerifiedBadge, cx } from "@/components/ui";
import { signOut } from "@/lib/data/auth";
import { getMe, myMembership, pendingReviewTrips, useDemo, useNow } from "@/lib/store";

export default function MyTripsPage() {
  const s = useDemo();
  const now = useNow();
  const router = useRouter();
  const [tab, setTab] = useState<"active" | "history">("active");

  if (!s || !now) return <Splash />;
  const me = getMe(s)!;

  const mine = s.trips.map((t) => ({ trip: t, m: myMembership(s, t.id) })).filter((x) => !!x.m);
  const active = mine
    .filter(({ trip, m }) => m!.status === "joined" && ["recruiting", "closed", "departed"].includes(trip.status))
    .sort((a, b) => a.trip.departAt.localeCompare(b.trip.departAt));
  const history = mine.filter((x) => !active.includes(x)).sort((a, b) => b.trip.departAt.localeCompare(a.trip.departAt));
  const pending = pendingReviewTrips(s);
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
                <TripRow key={t.id} s={s} trip={t} now={now} href={`/trips/${t.id}/review`} note="去互評" />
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
            {list.map(({ trip, m }) => (
              <TripRow
                key={trip.id}
                s={s}
                trip={trip}
                now={now}
                showStatus
                note={m!.status === "left" ? "你已退出" : m!.status === "no_show" ? "你未到場" : undefined}
                href={
                  m!.status === "left" ? `/trips/${trip.id}` : trip.status === "completed" ? `/trips/${trip.id}/review` : `/trips/${trip.id}/chat`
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
