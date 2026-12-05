"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar, Button, Empty, Sheet, Splash, StatusBadge, TopBar, cx, toast } from "@/components/ui";
import { MEMBER_STATUS, hhmm, pickupShort, tripTime } from "@/lib/format";
import { cancelTrip, checkInArrival, closeRecruiting, completeTrip, confirmArrival, departTrip, leaveTrip, listArrivalMembers, listMessages, markNoShow, sendMessage, subscribeMessages } from "@/lib/data/chat";
import { useData, useNow } from "@/lib/data/hooks";
import { getRatingSummaries } from "@/lib/data/ratings";
import { getTrip, subscribeTripChanges } from "@/lib/data/trips";
import type { MessageView, Result } from "@/lib/data/types";

type SheetKind = null | "members" | "close" | "depart" | "complete" | "cancel" | "leave" | "arrival" | "no-show";

export default function TripChat() {
  const { id } = useParams<{ id: string }>();
  const now = useNow();
  const router = useRouter();
  const [text, setText] = useState("");
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [noShow, setNoShow] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [arrivalTarget, setArrivalTarget] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  const tripData = useData(() => getTrip(id), [id]);
  const arrivals = useData(() => listArrivalMembers(id), [id]);
  const ratingIds = (tripData.data?.trip?.members ?? [])
    .filter((m) => ["joined", "completed", "no_show"].includes(m.status)).map((m) => m.userId).sort().join(",");
  const ratings = useData(() => getRatingSummaries(ratingIds ? ratingIds.split(",") : []), [ratingIds]);
  const history = useData(() => listMessages(id), [id]);
  // 行程／成員更新不一定附帶聊天訊息，獨立訂閱並在離開或換團時清理。
  useEffect(() => subscribeTripChanges(id), [id]);
  // 進入聊天室後收到的新訊息（正式版來自 Realtime）
  const [liveState, setLiveState] = useState<{ tripId: string; messages: MessageView[] }>({ tripId: id, messages: [] });
  const live = liveState.tripId === id ? liveState.messages : [];
  useEffect(
    () =>
      subscribeMessages(id, (m) =>
        setLiveState((current) => ({
          tripId: id,
          messages: [...(current.tripId === id ? current.messages : []), m],
        })),
      ),
    [id],
  );

  const seen = new Set<string>();
  // 暱稱查詢可能逆序回來；歷史補讀與 Realtime 合併後統一排序。
  // bigint 訊息 ID 不轉成 Number，避免超出安全整數後比較失準。
  const messages = [...(history.data?.messages ?? []), ...live]
    .filter((m) => !seen.has(m.id) && !!seen.add(m.id))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)
      || (BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0));
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  if (!now || tripData.loading || history.loading) return <Splash />;
  const loadError = tripData.error ?? history.error;
  if (loadError) {
    return (
      <>
        <TopBar title="團內聊天室" back="/" />
        <div className="p-4">
          <Empty>{loadError}</Empty>
        </div>
      </>
    );
  }

  const trip = tripData.data?.trip;
  if (!trip || !["joined", "completed", "no_show"].includes(trip.myStatus ?? "")) {
    return (
      <>
        <TopBar title="團內聊天室" back="/" />
        <div className="p-4">
          <Empty>
            只有團內成員可以看聊天室
            <br />
            <Link href={`/trips/${id}`} className="mt-2 inline-block text-brand">
              查看行程明細 →
            </Link>
          </Empty>
        </div>
      </>
    );
  }

  const isHost = trip.myRole === "host";
  const expired = trip.status === "recruiting" && Date.parse(trip.departAt) < now;
  const members = trip.members.filter((m) => ["joined", "completed", "no_show"].includes(m.status));
  const arrivalById = new Map((arrivals.data?.members ?? []).map((m) => [m.userId, m]));
  const joined = (arrivals.data?.members ?? []).filter((m) => m.status === "joined");
  const missing = joined.filter((m) => !m.arrivedAt).length;
  const allArrived = !arrivals.loading && !arrivals.error && joined.length > 0 && missing === 0;
  const mineArrived = joined.find((m) => m.isMe)?.arrivedAt;
  const isNoShow = trip.myStatus === "no_show" || arrivals.data?.members.some((m) => m.isMe && m.status === "no_show");
  const arrivalList = (arrivals.data?.members ?? []).filter((m) => m.status === "joined" || m.status === "no_show");
  const summaries = new Map((ratings.data?.summaries ?? []).map((r) => [r.userId, r]));
  const others = members.filter((m) => m.userId !== trip.host.id && m.role !== "host" && m.status === "joined");

  function ratingLabel(userId: string) {
    if (ratings.loading) return "讀取評分…";
    if (ratings.error) return "評分暫時無法載入";
    const summary = summaries.get(userId);
    return summary?.avgScore != null ? `平均 ${summary.avgScore.toFixed(1)} 分 · ${summary.ratingCount} 次評分` : "尚無評分";
  }

  async function run(fn: () => Promise<Result>, ok: string) {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const r = await fn();
      if (r.ok) setSheet(null);
      else setActionError(r.reason);
      toast(r.ok ? ok : r.reason);
    } catch {
      const reason = "連線失敗，請確認網路後重試";
      setActionError(reason);
      toast(reason);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-[calc(100dvh-1.75rem)] flex-col">
      <TopBar
        back={`/trips/${trip.id}`}
        title={
          <span className="flex flex-col leading-tight">
            <span>
              {pickupShort(trip.pickup)} → {trip.destination}
            </span>
            <span className="text-xs font-normal text-muted">{tripTime(trip.departAt, now)}</span>
          </span>
        }
        right={
          <button onClick={() => setSheet("members")} className="mr-1 flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1.5 text-xs">
           {members.length}/{trip.maxMembers}
          </button>
        }
      />

      {/* 狀態列與主揪操作 */}
      <div className="border-b border-line bg-white px-4 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm">
            {expired ? <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs text-muted">已過出發時間</span> : <StatusBadge status={trip.status} />}
            {isHost && <span className="text-xs text-muted">你是主揪</span>}
          </div>
          {!isHost && !isNoShow && (trip.status === "recruiting" || trip.status === "closed") && (
            <button className="text-xs font-medium text-ink" onClick={() => setSheet("leave")}>
              退出行程
            </button>
          )}
        </div>
        {isNoShow && <p role="status" className="mt-2 rounded-xl bg-zinc-100 p-3 text-sm">你已被標記未到場，這趟行程無法評分。</p>}
        {expired && (
          <div role="status" className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-100 p-3 text-sm">
            <span>已過出發時間，行程還沒停止招募</span>
            {isHost && <Button variant="danger" className="h-9 text-sm" onClick={() => setSheet("cancel")}>取消行程</Button>}
          </div>
        )}
        {isHost && (
          <div className="mt-2 flex gap-2">
            {trip.status === "recruiting" && (
              <Button className="h-9 flex-1 text-sm" onClick={() => setSheet("close")}>
                停止招募
              </Button>
            )}
            {trip.status === "closed" && (
              <Button className="h-9 flex-1 text-sm" disabled={!allArrived || busy} onClick={() => setSheet("depart")}>
                {arrivals.error ? "到場名單讀取失敗" : arrivals.loading ? "讀取到場名單…" : allArrived ? "標記出發" : `還差 ${missing} 人到場`}
              </Button>
            )}
            {trip.status === "departed" && (
              <Button
                className="h-9 flex-1 text-sm"
                onClick={() => {
                  setNoShow([]);
                  setSheet("complete");
                }}
              >
                標記完成
              </Button>
            )}
            {!expired && (trip.status === "recruiting" || trip.status === "closed") && (
              <Button variant="danger" className="h-9 text-sm" onClick={() => setSheet("cancel")}>
                取消行程
              </Button>
            )}
          </div>
        )}
        {trip.status === "closed" && (
          <section aria-label="到場確認" className="mt-3 border-t border-line pt-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium">到場名單</h2>
              <button className="text-xs underline" onClick={arrivals.reload}>重新讀取</button>
            </div>
            <p className="mt-1 text-xs text-muted">定位只用來確認是否在上車點 150 公尺內，不保存原始座標。無法定位時可請主揪手動確認。</p>
            {arrivals.error ? <p role="alert" className="mt-2 text-sm">{arrivals.error}</p> : arrivals.loading ? (
              <p className="mt-2 text-sm text-muted">讀取到場名單…</p>
            ) : (
              <ul className="my-2 divide-y divide-line">
                {arrivalList.map((m) => (
                  <li key={m.userId} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1 break-words">{m.nickname}{m.isMe && "（你）"}</span>
                    <span className="text-xs text-muted">{m.status === "no_show" ? "已標記未到場" : m.arrivedAt ? m.arrivedBy === "gps" ? "已到場 · 定位" : "已到場 · 主揪確認" : "未到場"}</span>
                    {isHost && m.status === "joined" && !m.arrivedAt && (
                      <div className="flex w-full justify-end gap-4">
                        <button className="shrink-0 text-xs underline" disabled={busy} onClick={() => { setActionError(null); setArrivalTarget(m.userId); setSheet("arrival"); }}>手動確認到場</button>
                        {m.userId !== trip.host.id && m.role !== "host" && !m.isMe && (
                          <button className="shrink-0 text-xs underline" disabled={busy} onClick={() => { setActionError(null); setArrivalTarget(m.userId); setSheet("no-show"); }}>標記未到場</button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!isNoShow && <Button block disabled={busy || !!mineArrived || arrivals.loading || !!arrivals.error} onClick={() => run(() => checkInArrival(trip.id), "已確認到場")}>
              {mineArrived ? "你已到場" : busy ? "處理中…" : "我到了"}
            </Button>}
          </section>
        )}
        {trip.status === "departed" && (
          <Link href={`/trips/${trip.id}/ride`} className="mt-2 flex h-9 items-center justify-center rounded-xl bg-brand text-sm font-medium text-white">查看行程中地圖 →</Link>
        )}
        {trip.status === "completed" && !isNoShow && (
          <Link href={`/trips/${trip.id}/review`} className="mt-2 flex h-9 items-center justify-center rounded-xl bg-brand text-sm font-medium text-white">
            行程已完成，去互評 →
          </Link>
        )}
      </div>

      {/* 訊息 */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((m) =>
          m.senderId === null ? (
            <div key={m.id} className="text-center">
              <span className="rounded-full bg-zinc-200/70 px-3 py-1 text-xs text-muted">{m.content}</span>
            </div>
          ) : m.isMine ? (
            <div key={m.id} className="flex items-end justify-end gap-1.5">
              <span className="text-[10px] text-muted">{hhmm(m.createdAt)}</span>
              <div className="max-w-[75%] rounded-2xl rounded-br-md bg-brand px-3 py-2 text-[15px] text-white">{m.content}</div>
            </div>
          ) : (
            <div key={m.id} className="flex items-end gap-2">
              <Avatar name={m.senderNickname ?? ""} size="sm" />
              <div className="max-w-[75%]">
                <div className="mb-0.5 text-xs text-muted">
                  {m.senderNickname}
                  {m.senderId === trip.host.id && " · 主揪"}
                </div>
                <div className="rounded-2xl rounded-bl-md bg-white px-3 py-2 text-[15px] shadow-sm">{m.content}</div>
              </div>
              <span className="text-[10px] text-muted">{hhmm(m.createdAt)}</span>
            </div>
          ),
        )}
        <div ref={bottom} />
      </div>

      {/* 輸入 */}
      <form
        className="flex gap-2 border-t border-line bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await sendMessage(trip.id, text);
          if (!r.ok) return toast(r.reason);
          setText("");
        }}
      >
        <input
          className="flex-1 rounded-full border border-line bg-canvas px-4 py-2.5 text-[15px] outline-none focus:border-brand"
          placeholder="輸入訊息…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" className="rounded-full" disabled={!text.trim()}>
          送出
        </Button>
      </form>

      {/* 底部彈窗 */}
      <Sheet open={sheet === "members"} onClose={() => setSheet(null)} title={`成員（${members.length}/${trip.maxMembers}）`}>
        <ul className="divide-y divide-line">
          {members.map((m) => (
            <li key={m.userId} className="flex items-center gap-3 py-2.5">
              <Avatar name={m.nickname} />
              <span className="flex-1">
                {m.nickname}
                {m.isMe && "（你）"}
                <span className="block text-xs text-muted">
                  {ratingLabel(m.userId)}
                  {arrivalById.get(m.userId)?.arrivedAt && ` · 已到場（${arrivalById.get(m.userId)?.arrivedBy === "gps" ? "定位" : "主揪確認"}）`}
                </span>
              </span>
              <span className="text-xs text-muted">{m.role === "host" ? "主揪" : MEMBER_STATUS[m.status]}</span>
            </li>
          ))}
        </ul>
      </Sheet>

      <Confirm
        open={sheet === "close"}
        onClose={() => setSheet(null)}
        title="停止招募？"
        body="停止後這團會從找團列表隱藏、不再接受新成員，聊天室照常可用。之後才能標記出發。"
        action="停止招募"
        onConfirm={() => run(() => closeRecruiting(trip.id), "已停止招募")}
      />
      <Confirm
        open={sheet === "arrival"}
        onClose={() => setSheet(null)}
        title="手動確認到場？"
        error={actionError}
        body={`請確認你已看到 ${members.find((m) => m.userId === arrivalTarget)?.nickname ?? "這位成員"} 本人到達上車點。`}
        action={busy ? "處理中…" : "確認到場"}
        disabled={busy || !arrivalTarget}
        onConfirm={() => arrivalTarget && run(() => confirmArrival(trip.id, arrivalTarget), "已手動確認到場")}
      />
      <Confirm
        open={sheet === "no-show"}
        onClose={() => setSheet(null)}
        title="標記未到場？"
        error={actionError}
        body={`確定 ${members.find((m) => m.userId === arrivalTarget)?.nickname ?? "這位成員"} 沒來嗎？標記後他會被記一次未到場，而且不能評分。`}
        action={busy ? "處理中…" : "標記未到場"}
        danger
        disabled={busy || !arrivalTarget}
        onConfirm={() => arrivalTarget && run(() => markNoShow(trip.id, arrivalTarget), "已標記未到場")}
      />
      <Confirm
        open={sheet === "depart"}
        onClose={() => setSheet(null)}
        title="標記出發？"
        body="確認大家都上車了嗎？出發後成員就不能退出。"
        action="已出發"
        disabled={!allArrived || busy}
        onConfirm={() => run(() => departTrip(trip.id), "已標記出發")}
      />
      <Confirm
        open={sheet === "cancel"}
        onClose={() => setSheet(null)}
        title="取消整個行程？"
        body="取消後無法復原，所有成員都會看到行程已取消。主揪不能單獨退出，只能取消行程。"
        action="取消行程"
        danger
        onConfirm={() => run(() => cancelTrip(trip.id), "行程已取消")}
      />
      <Confirm
        open={sheet === "leave"}
        onClose={() => setSheet(null)}
        title="退出這個行程？"
        body={
          trip.status === "closed"
            ? "主揪已停止招募，這時退出會留下一筆退出紀錄（不會被處罰）。"
            : "退出後名額會釋出給其他人。"
        }
        action="退出"
        danger
        onConfirm={async () => {
          const r = await leaveTrip(trip.id);
          setSheet(null);
          if (!r.ok) toast(r.reason);
          else {
            toast("已退出行程");
            router.replace("/me");
          }
        }}
      />

      <Sheet open={sheet === "complete"} onClose={() => setSheet(null)} title="標記完成">
        <p className="mb-3 text-sm text-muted">有沒有人沒到場？勾選的成員會被記錄為「未到場」（不會自動處罰）。</p>
        {others.length === 0 ? (
          <p className="text-sm text-muted">團內只有你一人。</p>
        ) : (
          <ul className="mb-4 space-y-2">
            {others.map((m) => (
              <li key={m.userId}>
                <label className={cx("flex items-center gap-3 rounded-xl border px-3 py-2.5", noShow.includes(m.userId) ? "border-zinc-400 bg-zinc-100" : "border-line")}>
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-brand"
                    checked={noShow.includes(m.userId)}
                    onChange={(e) => setNoShow((v) => (e.target.checked ? [...v, m.userId] : v.filter((x) => x !== m.userId)))}
                  />
                  <Avatar name={m.nickname} size="sm" />
                  <span className="flex-1">{m.nickname}</span>
                  {noShow.includes(m.userId) && <span className="text-xs font-medium text-ink">未到場</span>}
                </label>
              </li>
            ))}
          </ul>
        )}
        <Button block onClick={() => run(() => completeTrip(trip.id, noShow), "行程已完成，記得互評")}>
          確認完成
        </Button>
      </Sheet>
    </div>
  );
}

function Confirm({
  open,
  onClose,
  title,
  body,
  action,
  danger,
  disabled,
  error,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  body: React.ReactNode;
  action: string;
  danger?: boolean;
  disabled?: boolean;
  error?: string | null;
  onConfirm: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="mb-5 text-sm leading-relaxed text-muted">{body}</p>
      {error && <p role="alert" className="mb-4 rounded-xl border border-line bg-zinc-100 p-3 text-sm">{error}</p>}
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onClose}>
          先不要
        </Button>
        <Button variant={danger ? "danger" : "primary"} className="flex-1" disabled={disabled} onClick={onConfirm}>
          {action}
        </Button>
      </div>
    </Sheet>
  );
}
