"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { Button, Card, Chip, Empty, Splash, TopBar, cx, inputClass, toast } from "@/components/ui";
import { MEMBER_STATUS, pickupShort, tripTime } from "@/lib/format";
import { useData, useNow } from "@/lib/data/hooks";
import { isReviewTarget, listMyReports, listMyTrips, reviewTargets, submitRating, submitReport } from "@/lib/data/reviews";
import { LOW_SCORE_REASONS, REPORT_CATEGORIES } from "@/lib/data/types";

export default function TripReview() {
  const { id } = useParams<{ id: string }>();
  const now = useNow();
  const [scores, setScores] = useState<Record<string, number>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [reportTarget, setReportTarget] = useState<string>("");
  const [category, setCategory] = useState("");
  const [desc, setDesc] = useState("");
  const [reportError, setReportError] = useState("");
  const [busy, setBusy] = useState(false);
  const tripData = useData(() => listMyTrips(), []);
  const targetData = useData(() => reviewTargets(id), [id]);
  const reportData = useData(() => listMyReports(id), [id]);

  const loadError = tripData.error ?? targetData.error ?? reportData.error;
  if (loadError) return <div className="p-4"><Empty>{loadError}</Empty></div>;
  if (!now || !tripData.data || !targetData.data || !reportData.data) return <Splash />;
  const trip = tripData.data.trips.find((trip) => trip.id === id);
  if (!trip || (trip.myStatus !== "joined" && trip.myStatus !== "completed" && trip.myStatus !== "no_show") || trip.status !== "completed") {
    return (
      <>
        <TopBar title="互評與回報" back="/me" />
        <div className="p-4">
          <Empty>行程完成後，同團成員才能互評</Empty>
        </div>
      </>
    );
  }

  const tripId = trip.id;
  const targets = targetData.data.targets;
  const reportTargets = trip.members.filter(isReviewTarget);
  const todo = targets.filter((m) => !m.myRating);
  const myReports = reportData.data.reports;

  async function submitAll() {
    for (const m of todo) {
      const sc = scores[m.userId];
      if (!sc) return setError(`請幫 ${m.nickname} 評分`);
      if (sc < 2 && !reasons[m.userId]) return setError(`給 ${m.nickname} 低於 2 分，請選擇原因`);
    }
    setBusy(true);
    for (const m of todo) {
      const r = await submitRating(tripId, m.userId, scores[m.userId], reasons[m.userId] ?? null);
      if (!r.ok) {
        setBusy(false);
        return setError(r.reason);
      }
    }
    setBusy(false);
    setError("");
    toast("互評已送出，謝謝！");
  }

  return (
    <div className="flex flex-col">
      <TopBar title="互評與回報" back={`/trips/${trip.id}/chat`} />
      <div className="space-y-4 p-4">
        <div className="text-sm text-muted">
          {tripTime(trip.departAt, now)} · {pickupShort(trip.pickup)} → {trip.destination}
        </div>

        <section className="space-y-3">
          <h2 className="font-semibold">幫同行者評分</h2>
          {trip.myStatus === "no_show" ? <Empty>未到場的成員無法評分</Empty> : targets.length === 0 && <Empty>這趟沒有其他同行者</Empty>}
          {targets.map((m) => {
            const done = m.myRating;
            const sc = done?.score ?? scores[m.userId] ?? 0;
            return (
              <Card key={m.userId}>
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <div className="font-medium">{m.nickname}</div>
                    <div className="text-xs text-muted">
                      {m.role === "host" ? "主揪" : "成員"} · {MEMBER_STATUS[m.status]}
                    </div>
                  </div>
                  {done && <span className="text-xs font-medium text-ink">已評分</span>}
                </div>
                <div className="mt-3 flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={!!done}
                      onClick={() => setScores((v) => ({ ...v, [m.userId]: n }))}
                      className={cx("text-3xl leading-none transition", n <= sc ? "text-ink" : "text-zinc-200", !done && "hover:scale-110")}
                      aria-label={`${n} 分`}
                    >
                      ★
                    </button>
                  ))}
                  {sc > 0 && <span className="ml-2 self-center text-sm text-muted">{sc} 分</span>}
                </div>
                {sc > 0 && sc < 2 && (
                  <div className="mt-3">
                    <p className="mb-1.5 text-xs font-medium font-medium text-ink">低於 2 分，請選擇原因（必填）</p>
                    <div className="flex flex-wrap gap-2">
                      {done ? (
                        <span className="text-sm">{done.reason}</span>
                      ) : (
                        LOW_SCORE_REASONS.map((r) => (
                          <Chip key={r} active={reasons[m.userId] === r} onClick={() => setReasons((v) => ({ ...v, [m.userId]: r }))}>
                            {r}
                          </Chip>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
          {error && <p className="text-sm font-medium text-ink">{error}</p>}
          {todo.length > 0 && (
            <Button block disabled={busy} onClick={submitAll}>
              送出評分
            </Button>
          )}
        </section>

        <section className="space-y-3 pt-2">
          <h2 className="font-semibold">問題回報</h2>
          <p className="text-xs text-muted">遇到狀況可以回報，只有你和管理者看得到。</p>
          <Card className="space-y-3">
            <div>
              <span className="mb-1.5 block text-sm font-medium">回報對象</span>
              <select className={inputClass} value={reportTarget} onChange={(e) => setReportTarget(e.target.value)}>
                <option value="">整趟行程（不針對特定人）</option>
                {reportTargets.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.nickname}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="mb-1.5 block text-sm font-medium">類別</span>
              <div className="flex flex-wrap gap-2">
                {REPORT_CATEGORIES.map((c) => (
                  <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
                    {c}
                  </Chip>
                ))}
              </div>
            </div>
            <textarea className={`${inputClass} min-h-24 resize-none`} placeholder="發生了什麼事？" value={desc} maxLength={500} onChange={(e) => setDesc(e.target.value)} />
            {reportError && <p className="text-sm font-medium text-ink">{reportError}</p>}
            <Button
              variant="secondary"
              block
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const r = await submitReport(tripId, reportTarget || null, category, desc);
                setBusy(false);
                if (!r.ok) return setReportError(r.reason);
                setReportError("");
                setCategory("");
                setDesc("");
                setReportTarget("");
                toast("已送出回報，管理者會盡快處理");
              }}
            >
              送出回報
            </Button>
          </Card>
          {myReports.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-muted">我在這趟送出的回報</p>
              {myReports.map((r) => (
                <div key={r.id} className="rounded-xl bg-white px-3 py-2.5 text-sm">
                  <div className="flex justify-between">
                    <span>{r.category}</span>
                    <span className={r.status === "resolved" ? "font-medium text-ink" : "font-medium text-ink"}>{r.status === "resolved" ? "已處理" : "處理中"}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
