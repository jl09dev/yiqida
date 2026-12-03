"use client";

import { useState } from "react";
import { Badge, Button, Card, Empty, Splash, cx, inputClass, toast } from "@/components/ui";
import { fullDate, pickupShort } from "@/lib/format";
import { basicStats, listReports, resolveReport } from "@/lib/data/admin";
import { useAuth } from "@/lib/data/auth";
import { useData } from "@/lib/data/hooks";

export default function AdminPage() {
  const auth = useAuth();
  const isAdmin = auth.status === "signedIn" && auth.profile.isAdmin;
  const [filter, setFilter] = useState<"pending" | "resolved">("pending");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const reportData = useData(() => listReports(), []);
  const statsData = useData(() => basicStats(), []);

  if (auth.status !== "signedIn") return <Splash />;
  if (!isAdmin)
    return (
      <div className="p-4">
        <Empty>只有管理者可以進入後台</Empty>
      </div>
    );

  const loadError = reportData.error ?? statsData.error;
  if (loadError) return <div className="p-4"><Empty>{loadError}</Empty></div>;
  if (!reportData.data || !statsData.data) return <Splash />;

  const stats = statsData.data.stats;
  const all = reportData.data.reports;
  const reports = all.filter((r) => r.status === filter);
  const pendingCount = all.filter((r) => r.status === "pending").length;

  return (
    <div className="flex flex-col">
      <header className="sticky top-(--banner-h) z-20 border-b border-line bg-white/95 px-4 py-4 backdrop-blur">
        <h1 className="text-xl font-bold">管理後台</h1>
        <p className="text-xs text-muted">只有管理者帳號看得到這頁</p>
      </header>

      <div className="space-y-5 p-4">
        <section>
          <h2 className="mb-2 text-sm font-semibold text-muted">試辦指標</h2>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="開團數" value={stats.tripCount} />
            <Stat label="成團率（≥2 人）" value={stats.tripCount ? `${Math.round(stats.formedRate * 100)}%` : "—"} />
            <Stat label="完成搭乘團數" value={stats.completedCount} />
            <Stat label="回頭使用人數" value={stats.returningUsers} />
          </div>
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-muted">問題回報</h2>
            <div className="flex rounded-lg bg-zinc-100 p-0.5 text-xs">
              {(
                [
                  ["pending", `待處理 ${pendingCount}`],
                  ["resolved", "已處理"],
                ] as const
              ).map(([k, label]) => (
                <button key={k} onClick={() => setFilter(k)} className={cx("rounded-md px-3 py-1", filter === k ? "bg-white font-medium shadow-sm" : "text-muted")}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {reports.length === 0 && <Empty>{filter === "pending" ? "沒有待處理的回報" : "還沒有處理過的回報"}</Empty>}
            {reports.map((r) => {
              const trip = r.trip;
              return (
                <Card key={r.id} className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Badge className="bg-zinc-100 font-medium text-ink">{r.category}</Badge>
                    <span className="text-xs text-muted">{fullDate(r.createdAt)}</span>
                  </div>
                  <p className="text-[15px]">{r.description}</p>
                  <dl className="grid grid-cols-[4.5rem_1fr] gap-y-1 text-xs">
                    <dt className="text-muted">回報者</dt>
                    <dd>{r.reporter.nickname}</dd>
                    <dt className="text-muted">被回報者</dt>
                    <dd>{r.reported ? r.reported.nickname : "（整趟行程）"}</dd>
                    <dt className="text-muted">行程</dt>
                    <dd>{trip ? `${fullDate(trip.departAt)} ${pickupShort(trip.pickup)} → ${trip.destination}` : "—"}</dd>
                    {r.reportedCredits && (
                      <>
                        <dt className="text-muted">信用紀錄</dt>
                        <dd>
                          {r.reportedCredits.noShow + r.reportedCredits.leftAfterClose === 0
                            ? "無"
                            : `未到場 ${r.reportedCredits.noShow} 次、停招後退出 ${r.reportedCredits.leftAfterClose} 次`}
                        </dd>
                      </>
                    )}
                  </dl>
                  {r.status === "resolved" ? (
                    <div className="rounded-xl bg-zinc-100 px-3 py-2 text-sm">
                      <div className="text-xs font-medium text-ink">處理決定 · {r.resolvedAt && fullDate(r.resolvedAt)}</div>
                      {r.decision}
                    </div>
                  ) : (
                    <div className="space-y-2 border-t border-line pt-3">
                      <textarea
                        className={`${inputClass} min-h-20 resize-none text-sm`}
                        placeholder="記錄處理決定，例如：已私訊提醒、列入觀察…"
                        value={drafts[r.id] ?? ""}
                        onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                      />
                      <Button
                        className="h-9 w-full text-sm"
                        disabled={!drafts[r.id]?.trim()}
                        onClick={async () => {
                          const res = await resolveReport(r.id, drafts[r.id] ?? "");
                          if (!res.ok) toast(res.reason);
                          else toast("已記錄處理決定");
                        }}
                      >
                        記錄並標記為已處理
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}
