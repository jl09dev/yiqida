"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, VerifiedBadge, toast } from "@/components/ui";
import { TRIP_STATUS, dayDiff, fullDate, pickupLabel, pickupShort, tripTime } from "@/lib/format";
import { activeMembers, getMe, getProfile, isActiveMember, joinTrip, nicknameOf, type DemoState } from "@/lib/store";
import { ME, PICKUPS, type Trip } from "@/mock/data";

/** 一組行程列的外框 */
export function TripList({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">{children}</div>;
}

/** 行程小標：目的地為主，時間與上車點為輔 */
export function TripRow({
  s,
  trip,
  now,
  href,
  onClick,
  showStatus,
  note,
}: {
  s: DemoState;
  trip: Trip;
  now: number;
  href?: string;
  onClick?: () => void;
  showStatus?: boolean;
  note?: string;
}) {
  const count = activeMembers(s, trip.id).length;
  const mine = isActiveMember(s, trip.id);
  const tags = [
    showStatus && TRIP_STATUS[trip.status].label,
    note,
    !note && mine && (trip.hostId === ME ? "我是主揪" : "已加入"),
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
export function TripInfo({ s, trip, now }: { s: DemoState; trip: Trip; now: number }) {
  const host = getProfile(s, trip.hostId);
  const members = activeMembers(s, trip.id);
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
          <span className="mr-2">{host?.nickname}</span>
          <VerifiedBadge />
        </Item>
        <Item label="人數">
          <span className="tabular-nums">
            {members.length} / {trip.maxMembers} 人
          </span>
          <span className="ml-2 text-sm text-muted">
            {members.map((m) => (m.userId === ME ? "你" : nicknameOf(s, m.userId))).join("、")}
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
export function TripBrief({ s, trip, now }: { s: DemoState; trip: Trip; now: number }) {
  const host = getProfile(s, trip.hostId);
  const members = activeMembers(s, trip.id);
  const hint = PICKUPS.find((p) => p.id === trip.pickup)?.hint;
  const others = members.filter((m) => m.userId !== trip.hostId).map((m) => (m.userId === ME ? "你" : nicknameOf(s, m.userId)));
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
            主揪 <span className="text-ink">{trip.hostId === ME ? "你" : host?.nickname}</span>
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
export function JoinAction({ s, trip, now }: { s: DemoState; trip: Trip; now: number }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const me = getMe(s);
  const host = getProfile(s, trip.hostId);

  if (isActiveMember(s, trip.id)) {
    return (
      <Link href={`/trips/${trip.id}/chat`} className="flex h-11 w-full items-center justify-center rounded-xl bg-brand font-medium text-white">
        進入團內聊天室
      </Link>
    );
  }

  let blocked = "";
  if (trip.status !== "recruiting") blocked = "這個團已停止招募";
  else if (new Date(trip.departAt).getTime() <= now) blocked = "出發時間已過";
  else if (activeMembers(s, trip.id).length >= trip.maxMembers) blocked = "名額已滿";
  else if (trip.genderPref === "same" && host?.gender !== me?.gender) blocked = "這個團限同性別";

  return (
    <div>
      {error && <p className="mb-2 text-sm font-medium">加入失敗：{error}</p>}
      <Button
        block
        disabled={!!blocked}
        onClick={() => {
          const r = joinTrip(trip.id);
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
