"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { MapPicker } from "@/components/MapPicker";
import { Button, Chip, Field, Splash, TopBar, cx, inputClass, toast } from "@/components/ui";
import { hhmm, toLocalInput } from "@/lib/format";
import { useNow } from "@/lib/data/hooks";
import { createTrip } from "@/lib/data/trips";
import { DESTINATION_QUICK, MAX_ADVANCE_DAYS, PICKUPS, placeOf, type Coord, type GenderPref, type PickupId } from "@/lib/data/types";
import { placeNameAt, searchPlaces, type PlaceResult } from "./places";

export default function NewTripPage() {
  const now = useNow();
  const router = useRouter();
  const [pickup, setPickup] = useState<PickupId>("zq10");
  const [destination, setDestination] = useState("");
  const [destCoord, setDestCoord] = useState<Coord | null>(null);
  const [pinnedByHand, setPinnedByHand] = useState(false);
  // null＝使用者還沒動過，顯示預設時間；動過之後只顯示使用者的值（選擇中途的空字串也保留）
  const [departAt, setDepartAt] = useState<string | null>(null);
  const [maxMembers, setMaxMembers] = useState(4);
  const [genderPref, setGenderPref] = useState<GenderPref>("any");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  /** 只採用最後一次點地圖的反查結果 */
  const lookup = useRef(0);

  if (!now) return <Splash />;

  const defaultTime = toLocalInput(Math.ceil((now + 3600_000) / 600_000) * 600_000);
  const time = departAt ?? defaultTime;
  const latest = now + MAX_ADVANCE_DAYS * 86400_000;
  const timeProblem = departTimeProblem(time, now, latest);
  // 空值只在送出時提示；選到過去或超過 7 天的時間馬上提示
  const showTimeProblem = !!timeProblem && !!time;
  const option = (active: boolean) => cx("h-11 rounded-xl border text-[15px]", active ? "border-brand bg-brand-soft font-medium" : "border-line bg-white");

  /** 輸入的名稱對得到常見地點時自動帶入位置，除非使用者已經自己點過地圖 */
  function changeDestination(text: string, force = false) {
    setDestination(text);
    const place = placeOf(text);
    if (place && (force || !pinnedByHand)) {
      setDestCoord(place.coord);
      if (force) setPinnedByHand(false);
    }
  }

  /** 按「搜尋」才查詢（Nominatim 不允許邊打字邊查） */
  async function search() {
    if (searching) return;
    setSearching(true);
    setSearchError("");
    setPlaces([]);
    const r = await searchPlaces(destination);
    setSearching(false);
    if (r.ok) setPlaces(r.places);
    else setSearchError(r.reason);
  }

  function choosePlace(place: PlaceResult) {
    setDestination(place.name);
    setDestCoord(place.coord);
    setPinnedByHand(true);
    setPlaces([]);
  }

  /** 點地圖或拖曳圖釘；目的地還沒填時自動填入反查的地名 */
  async function pinOnMap(coord: Coord) {
    setDestCoord(coord);
    setPinnedByHand(true);
    setPlaces([]);
    setSearchError("");
    if (destination.trim()) return;
    const id = ++lookup.current;
    setLookingUp(true);
    const name = await placeNameAt(coord);
    if (id !== lookup.current) return;
    setLookingUp(false);
    // 查詢期間使用者若已自己輸入，就不覆蓋
    if (name) setDestination((current) => (current.trim() ? current : name));
  }

  return (
    <div className="flex flex-col">
      <TopBar title="開團" back="/" />
      <form
        className="space-y-6 px-4 pt-4 pb-6"
        onSubmit={async (e) => {
          e.preventDefault();
          if (timeProblem) return setError(timeProblem);
          setBusy(true);
          const r = await createTrip({ pickup, destination, destCoord, departAt: time, maxMembers, genderPref, note });
          setBusy(false);
          if (!r.ok) return setError(r.reason);
          toast("開團成功，你是這團的主揪");
          router.replace(`/trips/${r.id}/chat`);
        }}
      >
        <div>
          <span className="mb-1.5 block text-sm font-medium">上車點</span>
          <div className="grid grid-cols-3 gap-2">
            {PICKUPS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPickup(p.id)}
                className={cx("rounded-xl border px-2 py-2.5 text-center text-sm", pickup === p.id ? "border-brand bg-brand-soft font-medium" : "border-line bg-white")}
              >
                {p.label}
                {p.hint && <span className="block text-[11px] font-normal text-muted">{p.hint}</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Field label="目的地">
            <div className="flex gap-2">
              <input
                className={cx(inputClass, "min-w-0 flex-1")}
                placeholder="例如：臺北車站東三門"
                value={destination}
                onChange={(e) => changeDestination(e.target.value)}
                onKeyDown={(e) => {
                  // 在目的地欄按 Enter 是搜尋，不是送出開團
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void search();
                  }
                }}
                enterKeyHint="search"
                maxLength={30}
              />
              <Button type="button" variant="secondary" className="shrink-0" disabled={searching || !destination.trim()} onClick={() => void search()}>
                {searching ? "搜尋中…" : "搜尋"}
              </Button>
            </div>
          </Field>
          {searchError && <p className="text-sm font-medium">{searchError}</p>}
          {places.length > 0 && (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
              {places.map((place) => (
                <li key={`${place.coord[0]},${place.coord[1]}`}>
                  <button type="button" className="w-full px-3 py-2.5 text-left hover:bg-zinc-50 active:bg-zinc-100" onClick={() => choosePlace(place)}>
                    <span className="block truncate">{place.name}</span>
                    {place.address && <span className="block truncate text-xs text-muted">{place.address}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            {DESTINATION_QUICK.map((d) => (
              <Chip key={d} active={destination === d} onClick={() => changeDestination(d, true)}>
                {d}
              </Chip>
            ))}
          </div>
          <MapPicker value={destCoord} onChange={(c) => void pinOnMap(c)} />
          <p className="text-xs text-muted">
            {lookingUp ? "正在查詢這個位置的地名…" : destCoord ? "已設定下車位置，可以再點地圖或拖曳圓點調整" : "在地圖上點一下，或輸入目的地後按搜尋"}
          </p>
        </div>

        <Field label="出發時間" hint={`只能選擇現在到 ${MAX_ADVANCE_DAYS} 天後的時間（最晚 ${monthDayTime(latest)}）`}>
          <input
            type="datetime-local"
            className={cx(inputClass, showTimeProblem && "border-red-600")}
            value={time}
            min={toLocalInput(now)}
            max={toLocalInput(latest)}
            aria-invalid={showTimeProblem}
            onChange={(e) => {
              setDepartAt(e.target.value);
              setError("");
            }}
          />
          {showTimeProblem && <span className="mt-1 block text-sm font-medium text-red-600">{timeProblem}</span>}
        </Field>

        <div>
          <span className="mb-1.5 block text-sm font-medium">人數上限（含你）</span>
          <div className="grid grid-cols-3 gap-2">
            {[2, 3, 4].map((n) => (
              <button key={n} type="button" onClick={() => setMaxMembers(n)} className={option(maxMembers === n)}>
                {n} 人
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium">同行條件</span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["any", "不限性別"],
                ["same", "限同性別"],
              ] as const
            ).map(([v, label]) => (
              <button key={v} type="button" onClick={() => setGenderPref(v)} className={option(genderPref === v)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <Field label="備註（選填）">
          <textarea
            className={`${inputClass} min-h-20 resize-none`}
            placeholder="集合細節、行李大小等"
            value={note}
            maxLength={100}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>

        <p className="text-xs leading-relaxed text-muted">費用預設 AA 分攤。一起搭不叫車、不代收代付，請在聊天室講好由誰叫車與怎麼付款。</p>

        {error && <p className="text-sm font-medium">{error}</p>}
        <Button type="submit" block disabled={busy || showTimeProblem}>
          {showTimeProblem ? timeProblem : "建立行程"}
        </Button>
      </form>
    </div>
  );
}

/** 出發時間不合法的原因；合法時為空字串。資料庫 create_trip 也會再檢查一次。 */
function departTimeProblem(value: string, now: number, latest: number) {
  const t = new Date(value).getTime();
  if (!value || !Number.isFinite(t)) return "請選擇出發時間";
  if (t <= now) return "出發時間必須晚於現在";
  if (t > latest) return `最多只能提前 ${MAX_ADVANCE_DAYS} 天開團`;
  return "";
}

/** 例如「12月9日 14:30」 */
function monthDayTime(t: number) {
  const d = new Date(t);
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hhmm(d.toISOString())}`;
}
