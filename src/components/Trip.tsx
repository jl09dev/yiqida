"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, VerifiedBadge, toast } from "@/components/ui";
import { TRIP_STATUS, dayDiff, fullDate, pickupLabel, pickupShort, tripTime } from "@/lib/format";
import { useData } from "@/lib/data/hooks";
import { getRatingSummaries } from "@/lib/data/ratings";
import { countSameTimeApplications, joinTrip, withdrawApplication } from "@/lib/data/trips";
import { PICKUPS, type RatingSummary, type TripView } from "@/lib/data/types";

/** 我是否在團內（已加入、已完成、未到場；申請中與被拒絕都不算） */
export function isInTrip(trip: TripView) {
  return trip.myStatus === "joined" || trip.myStatus === "completed" || trip.myStatus === "no_show";
}

/** 招募中的行程過了出發時間後，畫面以過期狀態呈現；不變更資料庫狀態。 */
export function isExpiredRecruiting(trip: TripView, now: number) {
  return trip.status === "recruiting" && Date.parse(trip.departAt) < now;
}

/** 讀取多人的平均評分；只拿得到彙總，看不到單筆評分與評分者 */
export function useRatings(userIds: string[]) {
  const key = [...new Set(userIds)].sort().join(",");
  const { data } = useData(() => getRatingSummaries(key ? key.split(",") : []), [key]);
  return new Map<string, RatingSummary>((data?.summaries ?? []).map((s) => [s.userId, s]));
}

/** 「4.6 ★・12 次」或「尚無評分」；還在讀取時為空字串 */
export function ratingText(summary: RatingSummary | undefined) {
  if (!summary) return "";
  if (summary.avgScore === null || summary.ratingCount < 1) return "尚無評分";
  return `${summary.avgScore.toFixed(1)} ★・${summary.ratingCount} 次`;
}

function Rating({ summary }: { summary: RatingSummary | undefined }) {
  const text = ratingText(summary);
  return text ? <span className="text-xs whitespace-nowrap text-muted tabular-nums">{text}</span> : null;
}

/** 一組行程列的外框 */
export function TripList({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">{children}</div>;
}

/** 行程小標：目的地為主，時間與上車點為輔 */
export function TripRow({
  trip,
  now,
  href,
  onClick,
  showStatus,
  note,
  hostRating,
}: {
  trip: TripView;
  now: number;
  href?: string;
  onClick?: () => void;
  showStatus?: boolean;
  note?: string;
  /** 主揪平均評分；傳入時在第二行顯示 */
  hostRating?: RatingSummary;
}) {
  const count = trip.memberCount;
  const mine = isInTrip(trip);
  const expired = isExpiredRecruiting(trip, now);
  const hostText = ratingText(hostRating);
  const tags = [
    showStatus && (expired ? "已過出發時間" : TRIP_STATUS[trip.status].label),
    note,
    !note && mine && (trip.myRole === "host" ? "我是主揪" : "已加入"),
    !note && trip.myStatus === "pending" && "申請中",
    !showStatus && trip.status === "recruiting" && count >= trip.maxMembers && "已滿",
    trip.genderPref === "same" && "限同性別",
  ].filter(Boolean);

  const body = (
    <>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[17px] font-semibold">{trip.destination}</div>
        <div className="mt-0.5 truncate text-sm text-muted">
          {tripTime(trip.departAt, now)} · {pickupShort(trip.pickup)}上車
        </div>
        {hostText && (
          <div className="mt-0.5 truncate text-xs text-muted">
            主揪 {trip.host.nickname} · {hostText}
          </div>
        )}
      </div>
      <div className="shrink-0 text-right">
        <div className="text-[15px] font-medium tabular-nums">
          {count}/{trip.maxMembers}
        </div>
        {tags.length > 0 && <div className="mt-0.5 text-xs text-muted">{tags.join(" · ")}</div>}
      </div>
    </>
  );
  const cls = "flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-zinc-50 active:bg-zinc-100";
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

/** 一個團的完整資訊（彈窗與明細頁共用） */
export function TripInfo({ trip, now }: { trip: TripView; now: number }) {
  const members = trip.members;
  const hint = PICKUPS.find((p) => p.id === trip.pickup)?.hint;
  const ratings = useRatings([trip.host.id, ...members.map((m) => m.userId)]);
  const others = members.filter((m) => m.userId !== trip.host.id);
  const expired = isExpiredRecruiting(trip, now);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-2xl font-bold tabular-nums">{tripTime(trip.departAt, now)}</div>
        <div className="text-xs text-muted">{expired ? "已過出發時間" : TRIP_STATUS[trip.status].label}</div>
      </div>
      {Math.abs(dayDiff(trip.departAt, now)) <= 1 && <div className="mt-0.5 text-xs text-muted">{fullDate(trip.departAt)}</div>}

      <dl className="mt-4 divide-y divide-line border-y border-line text-[15px]">
        <Item label="上車">
          {pickupLabel(trip.pickup)}
          {hint && <span className="ml-1 text-xs text-muted">{hint}</span>}
        </Item>
        <Item label="下車">{trip.destination}</Item>
        <Item label="主揪">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{trip.myRole === "host" ? "你" : trip.host.nickname}</span>
            <VerifiedBadge />
            <Rating summary={ratings.get(trip.host.id)} />
          </div>
        </Item>
        <Item label="人數">
          <span className="tabular-nums">
            {members.length} / {trip.maxMembers} 人
          </span>
          {others.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-sm">
              {others.map((m) => (
                <li key={m.userId} className="flex items-center justify-between gap-2">
                  <span className="truncate">{m.isMe ? "你" : m.nickname}</span>
                  <Rating summary={ratings.get(m.userId)} />
                </li>
              ))}
            </ul>
          )}
        </Item>
        <Item label="條件">{trip.genderPref === "same" ? "限同性別" : "不限性別"}</Item>
        <Item label="費用">AA 分攤，平台不代收代付</Item>
        {trip.note && <Item label="備註">{trip.note}</Item>}
      </dl>
    </div>
  );
}

/** 地圖小卡用的精簡版：幾行字放完一個團的所有資訊 */
export function TripBrief({ trip, now }: { trip: TripView; now: number }) {
  const members = trip.members;
  const hint = PICKUPS.find((p) => p.id === trip.pickup)?.hint;
  const others = members.filter((m) => m.role !== "host").map((m) => (m.isMe ? "你" : m.nickname));
  const ratings = useRatings([trip.host.id]);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 truncate text-xl font-bold">{trip.destination}</h2>
        <span className="shrink-0 text-[15px] font-medium tabular-nums">
          {members.length}/{trip.maxMembers} 人
        </span>
      </div>
      <p className="mt-1 text-[15px]">
        <span className="font-semibold tabular-nums">{tripTime(trip.departAt, now)}</span>
        <span className="text-muted"> · </span>
        {pickupLabel(trip.pickup)}上車
        {hint && <span className="text-xs text-muted">（{hint}）</span>}
      </p>
      <div className="mt-2 space-y-1 text-sm text-muted">
        <p className="flex flex-wrap items-center gap-x-2">
          <span>
            主揪 <span className="text-ink">{trip.myRole === "host" ? "你" : trip.host.nickname}</span>
          </span>
          <VerifiedBadge />
          <Rating summary={ratings.get(trip.host.id)} />
        </p>
        <p>
          {others.length > 0 ? `同行 ${others.join("、")}` : "還沒有其他成員"} · {trip.genderPref === "same" ? "限同性別" : "不限性別"} · 費用 AA，平台不代收
        </p>
        {trip.note && <p className="text-ink">「{trip.note}」</p>}
      </div>
    </div>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 py-2.5">
      <dt className="w-10 shrink-0 text-sm leading-6 text-muted">{label}</dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  );
}

/** 申請按鈕：已在團內改為進入聊天室；申請中可撤回；被拒絕顯示結果 */
export function JoinAction({ trip, now }: { trip: TripView; now: number }) {
  const pathname = usePathname();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (isInTrip(trip)) {
    return (
      <div className="space-y-2">
        <Link href={`/trips/${trip.id}/chat`} className="flex h-11 w-full items-center justify-center rounded-xl bg-brand font-medium text-white">
          進入團內聊天室
        </Link>
        {trip.myRole === "host" && trip.status === "recruiting" && pathname !== `/trips/${trip.id}` && (
          <Link href={`/trips/${trip.id}`} className="block text-center text-sm text-muted underline underline-offset-4">
            查看申請者
          </Link>
        )}
      </div>
    );
  }

  const expired = isExpiredRecruiting(trip, now);
  const closed = trip.status !== "recruiting" || expired;

  if (trip.myStatus === "rejected") {
    return <p className="rounded-xl bg-zinc-100 py-3 text-center text-sm">主揪未同意這次申請</p>;
  }

  if (trip.myStatus === "pending") {
    return (
      <div className="space-y-2">
        <p className="rounded-xl bg-zinc-100 py-3 text-center text-sm">
          {expired ? "已過出發時間，這次申請未成立" : closed ? "這個團已停止招募，申請未獲同意" : "已送出申請，等待主揪核准"}
        </p>
        {error && <p className="text-sm font-medium">撤回失敗：{error}</p>}
        <Button
          block
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await withdrawApplication(trip.id);
            setBusy(false);
            if (!r.ok) return setError(r.reason);
            setError("");
            toast("已撤回申請");
          }}
        >
          撤回申請
        </Button>
      </div>
    );
  }

  if (expired) return null;

  let blocked = "";
  if (trip.status !== "recruiting") blocked = "這個團已停止招募";
  else if (trip.memberCount >= trip.maxMembers) blocked = "名額已滿";
  else if (!trip.meetsGenderPref) blocked = "這個團限同性別";

  return (
    <div>
      {error && <p className="mb-2 text-sm font-medium">申請失敗：{error}</p>}
      <Button
        block
        disabled={!!blocked || busy}
        onClick={async () => {
          setBusy(true);
          const r = await joinTrip(trip.id);
          setBusy(false);
          if (!r.ok) return setError(r.reason);
          setError("");
          toast("已送出申請，等待主揪核准");
        }}
      >
        {blocked || "申請加入"}
      </Button>
      {!blocked && <SameTimeHint trip={trip} />}
    </div>
  );
}

/** 申請按鈕下方：我在同時段已申請幾團。可以同時申請，但被其中一團同意後，其他團就不能再同意。 */
function SameTimeHint({ trip }: { trip: TripView }) {
  const { data } = useData(() => countSameTimeApplications(trip), [trip.id, trip.departAt]);
  if (!data?.count) return null;
  return (
    <p className="mt-2 text-xs text-muted">
      你在同時段已申請 {data.count} 團，被其中一團同意後，其他團就不能再同意你
    </p>
  );
}
