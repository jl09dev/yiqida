"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar, Button, Empty, Sheet, Splash, StatusBadge, TopBar, cx, toast } from "@/components/ui";
import { MEMBER_STATUS, hhmm, pickupShort, tripTime } from "@/lib/format";
import {
  activeMembers,
  completeTrip,
  isActiveMember,
  leaveTrip,
  myMembership,
  nicknameOf,
  sendMessage,
  setTripStatus,
  useDemo,
  useNow,
} from "@/lib/store";
import { ME } from "@/mock/data";

type SheetKind = null | "members" | "close" | "depart" | "complete" | "cancel" | "leave";

export default function TripChat() {
  const { id } = useParams<{ id: string }>();
  const s = useDemo();
  const now = useNow();
  const router = useRouter();
  const [text, setText] = useState("");
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [noShow, setNoShow] = useState<string[]>([]);
  const bottom = useRef<HTMLDivElement>(null);

  const msgCount = s?.messages.filter((m) => m.tripId === id).length ?? 0;
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [msgCount]);

  if (!s || !now) return <Splash />;
  const trip = s.trips.find((t) => t.id === id);
  if (!trip || !isActiveMember(s, trip.id)) {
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

  const isHost = trip.hostId === ME;
  const mine = myMembership(s, trip.id)!;
  const members = activeMembers(s, trip.id);
  const messages = s.messages.filter((m) => m.tripId === trip.id);
  const others = members.filter((m) => m.userId !== ME);

  function run(fn: () => { ok: boolean; reason?: string }, ok: string) {
    const r = fn();
    setSheet(null);
    if (!r.ok && "reason" in r) toast(r.reason ?? "操作失敗");
    else toast(ok);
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
            <StatusBadge status={trip.status} />
            {isHost && <span className="text-xs text-muted">你是主揪</span>}
          </div>
          {!isHost && (trip.status === "recruiting" || trip.status === "closed") && (
            <button className="text-xs font-medium text-ink" onClick={() => setSheet("leave")}>
              退出行程
            </button>
          )}
        </div>
        {isHost && (
          <div className="mt-2 flex gap-2">
            {trip.status === "recruiting" && (
              <Button className="h-9 flex-1 text-sm" onClick={() => setSheet("close")}>
                停止招募
              </Button>
            )}
            {trip.status === "closed" && (
              <Button className="h-9 flex-1 text-sm" onClick={() => setSheet("depart")}>
                標記出發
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
            {(trip.status === "recruiting" || trip.status === "closed") && (
              <Button variant="danger" className="h-9 text-sm" onClick={() => setSheet("cancel")}>
                取消行程
              </Button>
            )}
          </div>
        )}
        {trip.status === "completed" && mine.status !== "left" && (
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
          ) : m.senderId === ME ? (
            <div key={m.id} className="flex items-end justify-end gap-1.5">
              <span className="text-[10px] text-muted">{hhmm(m.createdAt)}</span>
              <div className="max-w-[75%] rounded-2xl rounded-br-md bg-brand px-3 py-2 text-[15px] text-white">{m.content}</div>
            </div>
          ) : (
            <div key={m.id} className="flex items-end gap-2">
              <Avatar name={nicknameOf(s, m.senderId)} size="sm" />
              <div className="max-w-[75%]">
                <div className="mb-0.5 text-xs text-muted">
                  {nicknameOf(s, m.senderId)}
                  {m.senderId === trip.hostId && " · 主揪"}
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
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(trip.id, text);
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
              <Avatar name={nicknameOf(s, m.userId)} />
              <span className="flex-1">
                {nicknameOf(s, m.userId)}
                {m.userId === ME && "（你）"}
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
        onConfirm={() => run(() => setTripStatus(trip.id, "close"), "已停止招募")}
      />
      <Confirm
        open={sheet === "depart"}
        onClose={() => setSheet(null)}
        title="標記出發？"
        body="確認大家都上車了嗎？出發後成員就不能退出。"
        action="已出發"
        onConfirm={() => run(() => setTripStatus(trip.id, "depart"), "已標記出發")}
      />
      <Confirm
        open={sheet === "cancel"}
        onClose={() => setSheet(null)}
        title="取消整個行程？"
        body="取消後無法復原，所有成員都會看到行程已取消。主揪不能單獨退出，只能取消行程。"
        action="取消行程"
        danger
        onConfirm={() => run(() => setTripStatus(trip.id, "cancel"), "行程已取消")}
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
        onConfirm={() => {
          const r = leaveTrip(trip.id);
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
                  <Avatar name={nicknameOf(s, m.userId)} size="sm" />
                  <span className="flex-1">{nicknameOf(s, m.userId)}</span>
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
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  body: React.ReactNode;
  action: string;
  danger?: boolean;
  onConfirm: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="mb-5 text-sm leading-relaxed text-muted">{body}</p>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onClose}>
          先不要
        </Button>
        <Button variant={danger ? "danger" : "primary"} className="flex-1" onClick={onConfirm}>
          {action}
        </Button>
      </div>
    </Sheet>
  );
}
