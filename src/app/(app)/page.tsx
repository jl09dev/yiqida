"use client";

import Link from "next/link";
import { useState } from "react";
import { MapView, type MapMarker } from "@/components/MapView";
import { JoinAction, TripBrief, TripInfo, TripList, TripRow, useRatings } from "@/components/Trip";
import { Button, Chip, Empty, Sheet, Splash } from "@/components/ui";
import { dayLabel } from "@/lib/format";
import { useData, useNow } from "@/lib/data/hooks";
import { listOpenTrips } from "@/lib/data/trips";
import { DESTINATION_QUICK, MAX_ADVANCE_DAYS, PICKUPS, placeOf, type PickupId, type TripView } from "@/lib/data/types";

/** 找不到合適的團時，唯一額外的開團入口（其他時候只用下方導覽列） */
function NewTripLink() {
  return (
    <p className="text-center text-sm">
      <Link href="/trips/new" className="text-muted underline underline-offset-4">
        沒有適合的？自己開一團
      </Link>
    </p>
  );
}

/** 距離在這個範圍內（約 300 公尺）的目的地合併成同一個圓點 */
const SAME_PLACE = 0.003;

/** 搜尋用：忽略空白與大小寫，「台」「臺」視為同一個字 */
function normalize(text: string) {
  return text.toLowerCase().replace(/\s+/g, "").replaceAll("台", "臺");
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" strokeLinecap="round" />
    </svg>
  );
}

export default function HomePage() {
  const now = useNow();
  const [view, setView] = useState<"map" | "list">("map");
  const [day, setDay] = useState<number | "all">("all");
  const [pickup, setPickup] = useState<PickupId | "all">("all");
  const [dest, setDest] = useState("");
  const [openPlace, setOpenPlace] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  // 目的地搜尋在地圖、列表都套用；在畫面上篩選，打字時不用每個字都重新向伺服器查詢
  const keyword = normalize(dest);
  const { data, error, loading, reload } = useData(() => listOpenTrips({ day, pickup }), [day, pickup]);
  const hostRatings = useRatings((data?.trips ?? []).map((t) => t.host.id));

  if (!now || (loading && !data)) return <Splash />;
  if (!data) {
    return (
      <div className="space-y-3 p-4">
        <Empty>{error ?? "目前無法讀取行程"}</Empty>
        <Button block variant="secondary" onClick={reload}>
          重新載入
        </Button>
      </div>
    );
  }
  const trips = keyword
    ? data.trips.filter((t) => normalize(t.destination).includes(keyword) || normalize(placeOf(t.destination)?.name ?? "").includes(keyword))
    : data.trips;
  const searchWord = dest.trim();
  const emptyText = searchWord ? `沒有去「${searchWord}」的團` : "目前沒有符合條件的團";

  const searchBox = (cls: string) => (
    <label className={cls}>
      <SearchIcon />
      <input
        type="search"
        enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-zinc-400 [&::-webkit-search-cancel-button]:hidden"
        placeholder="搜尋目的地，例如 臺北車站"
        value={dest}
        onChange={(e) => {
          setDest(e.target.value);
          setOpenId(null);
          setOpenPlace(null);
        }}
        aria-label="搜尋目的地"
      />
      {dest && (
        <button type="button" onClick={() => setDest("")} className="-mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted" aria-label="清除搜尋">
          ✕
        </button>
      )}
    </label>
  );

  // 依下車座標分組，同一個地點的團共用一個圓點
  const groups: { marker: MapMarker; trips: TripView[] }[] = [];
  const offMap: TripView[] = [];
  for (const t of trips) {
    const coord = t.destCoord;
    if (!coord) {
      offMap.push(t);
      continue;
    }
    let g = groups.find((x) => Math.abs(x.marker.coord[0] - coord[0]) < SAME_PLACE && Math.abs(x.marker.coord[1] - coord[1]) < SAME_PLACE);
    if (!g) {
      g = { marker: { key: `${coord[0].toFixed(4)},${coord[1].toFixed(4)}`, label: placeOf(t.destination)?.name ?? t.destination, coord, count: 0 }, trips: [] };
      groups.push(g);
    }
    g.trips.push(t);
    g.marker.count = g.trips.length;
  }

  const group = groups.find((g) => g.marker.key === openPlace);
  const open = openId ? trips.find((t) => t.id === openId) : undefined;
  const close = () => {
    setOpenId(null);
    setOpenPlace(null);
  };

  const days = Array.from({ length: MAX_ADVANCE_DAYS + 1 }, (_, i) => i);
  const filters = (cls: string) => (
    <>
      <select className={cls} value={String(day)} onChange={(e) => setDay(e.target.value === "all" ? "all" : Number(e.target.value))} aria-label="日期">
        <option value="all">全部日期</option>
        {days.map((d) => (
          <option key={d} value={d}>
            {dayLabel(new Date(now + d * 86400_000).toISOString(), now)}
          </option>
        ))}
      </select>
      <select className={cls} value={pickup} onChange={(e) => setPickup(e.target.value as PickupId | "all")} aria-label="上車點">
        <option value="all">全部上車點</option>
        {PICKUPS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
    </>
  );

  if (view === "list") {
    return (
      <div className="flex flex-col">
        <header className="sticky top-(--banner-h) z-20 space-y-2.5 border-b border-line bg-white px-4 pt-4 pb-3">
          <div className="flex items-center gap-2">
            <h1 className="flex-1 text-xl font-bold">找團</h1>
            <button onClick={() => setView("map")} className="h-9 rounded-full border border-line px-4 text-sm">
              地圖
            </button>
          </div>
          {searchBox("flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15")}
          <div className="flex gap-2">{filters("h-9 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 text-sm outline-none")}</div>
          <div className="flex gap-2 overflow-x-auto">
            {DESTINATION_QUICK.map((d) => (
              <Chip key={d} active={dest === d} onClick={() => setDest(dest === d ? "" : d)}>
                {d}
              </Chip>
            ))}
          </div>
        </header>
        <div className="space-y-2 p-4">
          <p className="text-xs text-muted">{searchWord ? `找到 ${trips.length} 個去「${searchWord}」的團` : `${trips.length} 個招募中的團`}</p>
          {trips.length === 0 ? (
            <>
              <Empty>{emptyText}</Empty>
              <NewTripLink />
            </>
          ) : (
            <TripList>
              {trips.map((t) => (
                <TripRow key={t.id} trip={t} now={now} hostRating={hostRatings.get(t.host.id)} onClick={() => setOpenId(t.id)} />
              ))}
            </TripList>
          )}
        </div>
        <Sheet open={!!open} onClose={close} title={open?.destination ?? ""}>
          {open && (
            <div className="space-y-5">
              <TripInfo trip={open} now={now} />
              <JoinAction trip={open} now={now} />
            </div>
          )}
        </Sheet>
      </div>
    );
  }

  const cardOpen = !!open || !!group;

  return (
    <div className="relative min-h-[420px] flex-1 overflow-hidden">
      <div className="absolute inset-0">
        <MapView
          markers={groups.map((g) => g.marker)}
          selected={openPlace}
          onBackground={close}
          onSelect={(key) => {
            // 只有一團就直接顯示；多團先列出讓使用者選
            const g = groups.find((x) => x.marker.key === key);
            setOpenPlace(key);
            setOpenId(g?.trips.length === 1 ? g.trips[0].id : null);
          }}
        />
      </div>

      {/* 浮在地圖上的搜尋列與篩選列 */}
      <div className="absolute inset-x-3 top-3 z-10 space-y-2">
        {searchBox("flex h-11 items-center gap-2 rounded-full bg-white px-4 shadow-md focus-within:ring-2 focus-within:ring-brand/20")}
        <div className="flex gap-2">
          {filters("h-10 min-w-0 flex-1 rounded-full border-0 bg-white px-3 text-sm shadow-md outline-none")}
          <button onClick={() => setView("list")} className="h-10 shrink-0 rounded-full bg-white px-4 text-sm shadow-md">
            列表
          </button>
        </div>
      </div>

      {!cardOpen && (
        <div className="pointer-events-none absolute inset-x-0 bottom-5 z-10 flex justify-center">
          <span className="pointer-events-auto rounded-full bg-white/95 px-3 py-1.5 text-xs text-muted shadow">
            {trips.length === 0 ? (
              <>
                {emptyText}・
                <Link href="/trips/new" className="text-ink underline underline-offset-4">
                  自己開一團
                </Link>
              </>
            ) : searchWord ? (
              `找到 ${trips.length} 個去「${searchWord}」的團，點黑色圓點看有哪些團`
            ) : (
              `${trips.length} 個招募中的團，點黑色圓點看有哪些團`
            )}
            {offMap.length > 0 && `（另有 ${offMap.length} 團只在列表）`}
          </span>
        </div>
      )}

      {/* 底部小卡：只佔下方一部分，地圖仍可操作 */}
      {cardOpen && (
        <div className="absolute inset-x-0 bottom-0 z-10 max-h-[55%] overflow-y-auto rounded-t-3xl bg-white px-5 pt-2.5 pb-5 shadow-[0_-4px_24px_rgb(0_0_0/0.12)]">
          <button onClick={close} className="mx-auto mb-2 block h-5 w-16" aria-label="關閉">
            <span className="mx-auto block h-1 w-10 rounded-full bg-zinc-300" />
          </button>
          {open ? (
            <div className="space-y-4">
              {group && group.trips.length > 1 && (
                <button className="text-sm text-muted underline underline-offset-4" onClick={() => setOpenId(null)}>
                  ← 這裡的 {group.trips.length} 個團
                </button>
              )}
              <TripBrief trip={open} now={now} />
              <JoinAction trip={open} now={now} />
            </div>
          ) : (
            group && (
              <div className="space-y-2">
                <h2 className="text-lg font-bold">
                  {group.marker.label} <span className="text-sm font-normal text-muted">{group.trips.length} 個團</span>
                </h2>
                <TripList>
                  {group.trips.map((t) => (
                    <TripRow key={t.id} trip={t} now={now} hostRating={hostRatings.get(t.host.id)} onClick={() => setOpenId(t.id)} />
                  ))}
                </TripList>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
