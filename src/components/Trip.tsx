"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, VerifiedBadge, toast } from "@/components/ui";
import { TRIP_STATUS, dayDiff, fullDate, pickupLabel, pickupShort, tripTime } from "@/lib/format";
import { joinTrip } from "@/lib/data/trips";
import { PICKUPS, type TripView } from "@/lib/data/types";

/** 我是否在團內（未退出） */
export function isInTrip(trip: TripView) {
  return trip.myStatus !== null && trip.myStatus !== "left";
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
}: {
  trip: TripView;
  now: number;
  href?: string;
  onClick?: () => void;
  showStatus?: boolean;
  note?: string;
}) {
  const count = trip.memberCount;
  const mine = isInTrip(trip);
  const tags = [
    showStatus && TRIP_STATUS[trip.status].label,
    note,
    !note && mine && (trip.myRole === "host" ? "我是主揪" : "已加入"),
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
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-2xl font-bold tabular-nums">{tripTime(trip.departAt, now)}</div>
        <div className="text-xs text-muted">{TRIP_STATUS[trip.status].label}</div>
      </div>
      {Math.abs(dayDiff(trip.departAt, now)) <= 1 && <div className="mt-0.5 text-xs text-muted">{fullDate(trip.departAt)}</div>}

      <dl className="mt-4 divide-y divide-line border-y border-line text-[15px]">
        <Item label="上車">
          {pickupLabel(trip.pickup)}
          {hint && <span className="ml-1 text-xs text-muted">{hint}</span>}
        </Item>
        <Item label="下車">{trip.destination}</Item>
        <Item label="主揪">
          <span className="mr-2">{trip.host.nickname}</span>
          <VerifiedBadge />
        </Item>
        <Item label="人數">
          <span className="tabular-nums">
            {members.length} / {trip.maxMembers} 人
          </span>
          <span className="ml-2 text-sm text-muted">
            {members.map((m) => (m.isMe ? "你" : m.nickname)).join("、")}
          </span>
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

/** 加入按鈕：已在團內則改為進入聊天室 */
export function JoinAction({ trip, now }: { trip: TripView; now: number }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (isInTrip(trip)) {
    return (
      <Link href={`/trips/${trip.id}/chat`} className="flex h-11 w-full items-center justify-center rounded-xl bg-brand font-medium text-white">
        進入團內聊天室
      </Link>
    );
  }

  let blocked = "";
  if (trip.status !== "recruiting") blocked = "這個團已停止招募";
  else if (new Date(trip.departAt).getTime() <= now) blocked = "出發時間已過";
  else if (trip.memberCount >= trip.maxMembers) blocked = "名額已滿";
  else if (!trip.meetsGenderPref) blocked = "這個團限同性別";

  return (
    <div>
      {error && <p className="mb-2 text-sm font-medium">加入失敗：{error}</p>}
      <Button
        block
        disabled={!!blocked || busy}
        onClick={async () => {
          setBusy(true);
          const r = await joinTrip(trip.id);
          setBusy(false);
          if (!r.ok) return setError(r.reason);
          toast("加入成功");
          router.push(`/trips/${trip.id}/chat`);
        }}
      >
        {blocked || "加入這一團"}
      </Button>
    </div>
  );
}
