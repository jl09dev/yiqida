"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { isExpiredRecruiting, isInTrip, JoinAction, TripInfo, ratingText, useRatings } from "@/components/Trip";
import { Button, Card, Empty, Splash, TopBar, toast } from "@/components/ui";
import { fullDate, pickupLabel } from "@/lib/format";
import { useAuth } from "@/lib/data/auth";
import { useData, useNow } from "@/lib/data/hooks";
import { approveMember, getTrip, listApplicants, rejectMember, subscribeTripChanges } from "@/lib/data/trips";
import type { Result, TripView } from "@/lib/data/types";

export default function TripDetail() {
  const { id } = useParams<{ id: string }>();
  const now = useNow();
  const { data, error, loading, reload } = useData(() => getTrip(id), [id]);
  // 有人申請、被同意、退出，或主揪改變狀態時，不用重新整理就更新
  useEffect(() => subscribeTripChanges(id), [id]);

  if (!now || (loading && !data)) return <Splash />;
  if (!data) {
    return (
      <div className="flex flex-col">
        <TopBar title="行程明細" back="/" />
        <div className="space-y-3 p-4">
          <Empty>{error ?? "目前無法讀取行程"}</Empty>
          <Button block variant="secondary" onClick={reload}>
            重新載入
          </Button>
        </div>
      </div>
    );
  }
  const trip = data.trip;

  return (
    <div className="flex flex-col">
      <TopBar title={trip?.destination ?? "行程明細"} back="/" />
      <div className="space-y-4 p-4">
        {trip ? (
          <>
            <Card className="space-y-5">
              <TripInfo trip={trip} now={now} />
              <JoinAction trip={trip} now={now} />
              {trip.status === "recruiting" && !isExpiredRecruiting(trip, now) && isInTrip(trip) && <InviteShare trip={trip} />}
            </Card>
            {trip.myRole === "host" && trip.status === "recruiting" && <Applicants trip={trip} now={now} />}
          </>
        ) : (
          <Empty>找不到這個行程</Empty>
        )}
      </div>
    </div>
  );
}

/**
 * 分享邀請：主揪與已加入成員把團的資訊做成一段文字，貼到 LINE 等聊天軟體。
 * 行程細節只出現在分享者自己送出的文字裡；連結本身只會導到登入頁與明細頁。
 */
function InviteShare({ trip }: { trip: TripView }) {
  const auth = useAuth();
  const [busy, setBusy] = useState(false);

  function message() {
    // 限同性別的團，主揪與成員性別相同，所以用分享者自己的性別說明條件
    const gender = auth.status === "signedIn" ? auth.profile.gender : null;
    const left = trip.maxMembers - trip.memberCount;
    const details = [
      `${fullDate(trip.departAt)} 出發`,
      left > 0 && `還差 ${left} 人`,
      trip.genderPref === "same" && (gender === "female" ? "限女生" : gender === "male" ? "限男生" : "限同性別"),
    ].filter(Boolean);
    const url = `${window.location.origin}/trips/${trip.id}`;
    const text = [
      `我在「一起搭」${trip.myRole === "host" ? "開了" : "參加了"}一團 🚕`,
      `${pickupLabel(trip.pickup)} → ${trip.destination}`,
      details.join("・"),
      "用政大信箱登入就能申請加入 👉",
    ].join("\n");
    return { title: "一起搭", text, url };
  }

  async function share() {
    setBusy(true);
    const data = message();
    try {
      if (!navigator.share) throw new Error("unsupported");
      await navigator.share(data);
    } catch (e) {
      // 使用者自己關掉分享選單：什麼都不做
      if (e instanceof DOMException && e.name === "AbortError") {
        setBusy(false);
        return;
      }
      // 不支援分享選單或分享失敗時，改成複製整段邀請訊息
      try {
        await navigator.clipboard.writeText(`${data.text} ${data.url}`);
        toast("已複製邀請訊息");
      } catch {
        toast("無法複製，請手動複製網址列的連結");
      }
    }
    setBusy(false);
  }

  return (
    <Button block variant="secondary" disabled={busy} onClick={share}>
      分享邀請
    </Button>
  );
}

/** 主揪審核申請：看平均評分後同意或拒絕；名額由資料庫在同意時檢查 */
function Applicants({ trip, now }: { trip: TripView; now: number }) {
  const { data, error } = useData(() => listApplicants(trip.id), [trip.id]);
  const applicants = data?.applicants ?? [];
  const ratings = useRatings(applicants.map((a) => a.userId));
  const [busyId, setBusyId] = useState<string | null>(null);
  const full = trip.memberCount >= trip.maxMembers;
  const expired = isExpiredRecruiting(trip, now);

  async function decide(userId: string, action: () => Promise<Result>, done: string) {
    setBusyId(userId);
    const r = await action();
    setBusyId(null);
    toast(r.ok ? done : r.reason);
  }

  return (
    <Card className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">申請者</h2>
        <span className="text-xs text-muted">
          {full ? "名額已滿" : `還有 ${trip.maxMembers - trip.memberCount} 個名額`}
        </span>
      </div>
      {!data ? (
        <p className="text-sm text-muted">{error ?? "讀取中…"}</p>
      ) : applicants.length === 0 ? (
        <p className="text-sm text-muted">目前沒有申請</p>
      ) : (
        <ul className="divide-y divide-line">
          {applicants.map((a) => (
            <li key={a.userId} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate">{a.nickname}</div>
                <div className="text-xs text-muted tabular-nums">{ratingText(ratings.get(a.userId)) || " "}</div>
              </div>
              <Button
                variant="secondary"
                className="h-9 px-3 text-sm"
                disabled={busyId !== null}
                onClick={() => decide(a.userId, () => rejectMember(trip.id, a.userId), `已拒絕 ${a.nickname}`)}
              >
                拒絕
              </Button>
              {expired ? (
                <span className="max-w-40 text-right text-xs text-muted">已過出發時間，請到聊天室取消行程</span>
              ) : (
                <Button
                  className="h-9 px-3 text-sm"
                  disabled={busyId !== null || full}
                  onClick={() => decide(a.userId, () => approveMember(trip.id, a.userId), `${a.nickname} 已加入`)}
                >
                  同意
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
