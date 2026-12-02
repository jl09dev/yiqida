import { PICKUPS, type PickupId, type TripStatus, type MemberStatus } from "@/lib/data/types";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

function startOfDay(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function dayDiff(iso: string, now: number) {
  return Math.round((startOfDay(new Date(iso).getTime()) - startOfDay(now)) / 86400_000);
}

export function hhmm(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function dayLabel(iso: string, now: number) {
  const diff = dayDiff(iso, now);
  const d = new Date(iso);
  const md = `${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）`;
  if (diff === 0) return "今天";
  if (diff === 1) return "明天";
  if (diff === -1) return "昨天";
  return md;
}

export function tripTime(iso: string, now: number) {
  return `${dayLabel(iso, now)} ${hhmm(iso)}`;
}

export function fullDate(iso: string) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）${hhmm(iso)}`;
}

export function pickupLabel(id: PickupId) {
  return PICKUPS.find((p) => p.id === id)?.label ?? id;
}

export function pickupShort(id: PickupId) {
  return PICKUPS.find((p) => p.id === id)?.short ?? id;
}

export const TRIP_STATUS: Record<TripStatus, { label: string; tone: string }> = {
  recruiting: { label: "招募中", tone: "bg-ink text-white" },
  closed: { label: "已停止招募", tone: "bg-zinc-200 text-ink" },
  departed: { label: "已出發", tone: "border border-ink text-ink" },
  completed: { label: "已完成", tone: "bg-zinc-100 text-muted" },
  cancelled: { label: "已取消", tone: "bg-zinc-100 text-zinc-400 line-through" },
};

export const MEMBER_STATUS: Record<MemberStatus, string> = {
  pending: "申請中",
  rejected: "已拒絕",
  joined: "已加入",
  left: "已退出",
  completed: "搭乘完成",
  no_show: "未到場",
};

/** 給 <input type="datetime-local"> 用的本地時間字串 */
export function toLocalInput(t: number) {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
