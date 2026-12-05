/**
 * 共用型別與常數（擁有者：A）。全專案唯一來源，不要在別處重複定義。
 * 需要新增欄位或常數時開 Issue 給 A。
 */

// ---- 回傳格式 ----

/** 所有資料函式的回傳格式：成功帶資料，失敗帶中文原因（頁面用 toast 顯示 reason） */
export type Result<T extends object = object> = ({ ok: true } & T) | { ok: false; reason: string };

// ---- 狀態與選項（對應資料表的 check 約束） ----

export type Gender = "male" | "female";
export type GenderPref = "any" | "same";
export type TripStatus = "recruiting" | "closed" | "departed" | "completed" | "cancelled";
export type MemberStatus = "pending" | "rejected" | "joined" | "left" | "completed" | "no_show";
export type MemberRole = "host" | "member";
export type PickupId = "zq10" | "main_gate" | "shanju";
export type ReportStatus = "pending" | "resolved";
export type CreditType = "left_after_close" | "no_show";

export const PICKUPS: { id: PickupId; label: string; short: string; hint?: string }[] = [
  { id: "zq10", label: "自強十舍門口", short: "自十", hint: "地圖 C92" },
  { id: "main_gate", label: "正門", short: "正門" },
  { id: "shanju", label: "山居", short: "山居" },
];

export const DESTINATION_QUICK = ["公館", "臺北車站", "信義"];
export const LOW_SCORE_REASONS = ["未到場", "嚴重遲到", "態度不佳", "未依約分攤費用", "其他"];
export const REPORT_CATEGORIES = ["未到場", "遲到", "不當言行或騷擾", "費用糾紛", "安全疑慮", "其他"];

export const MAX_ADVANCE_DAYS = 7;
export const MIN_MEMBERS = 2;
export const MAX_MEMBERS = 4;
/** 政大信箱：@nccu.edu.tw 或學生 Google 帳號 @g.nccu.edu.tw */
export const NCCU_EMAIL = /^[^\s@]+@(g\.)?nccu\.edu\.tw$/i;
export const NCCU_EMAIL_HINT = "只接受政大信箱（@nccu.edu.tw 或 @g.nccu.edu.tw）";

// ---- 地圖 ----

export type Coord = [lat: number, lng: number];

/** 政大（地圖中心參考點） */
export const NCCU_COORD: Coord = [24.9869, 121.5762];

/** 常見地點：開團時輸入的目的地包含這些名稱，就自動帶入座標 */
export const KNOWN_PLACES: { name: string; aliases?: string[]; coord: Coord }[] = [
  { name: "公館", coord: [25.0147, 121.5343] },
  { name: "臺北車站", aliases: ["台北車站", "北車"], coord: [25.0478, 121.517] },
  { name: "信義", aliases: ["市政府", "101"], coord: [25.0339, 121.5645] },
  { name: "松山機場", coord: [25.0634, 121.5519] },
  { name: "動物園", coord: [24.9983, 121.5795] },
  { name: "景美", coord: [24.9929, 121.541] },
  { name: "西門", coord: [25.0421, 121.5081] },
  { name: "南港", coord: [25.053, 121.607] },
  { name: "板橋", coord: [25.0143, 121.4633] },
];

export function placeOf(destination: string) {
  return KNOWN_PLACES.find((p) => [p.name, ...(p.aliases ?? [])].some((n) => destination.includes(n)));
}

// ---- 頁面使用的資料形狀 ----
// 「我」相關的欄位（isMe、myRole…）由資料函式依目前登入者算好，頁面不需要知道自己的 id。

export interface MemberView {
  userId: string;
  nickname: string;
  role: MemberRole;
  status: MemberStatus;
  isMe: boolean;
  /** 舊版資料來源未載入時為 undefined；未到場為 null */
  arrivedAt?: string | null;
  arrivedBy?: ArrivalMethod | null;
}

export interface TripView {
  id: string;
  pickup: PickupId;
  destination: string;
  destCoord: Coord | null;
  departAt: string; // ISO
  maxMembers: number; // 2–4，含主揪
  genderPref: GenderPref;
  note: string;
  status: TripStatus;
  createdAt: string;
  host: { id: string; nickname: string };
  /** 目前人數：未退出的成員數 */
  memberCount: number;
  /** 未退出的成員（含主揪） */
  members: MemberView[];
  /** 我在這團的角色與狀態；不在團內（從未加入）為 null */
  myRole: MemberRole | null;
  myStatus: MemberStatus | null;
  /** 我是否符合這團的性別條件（不限性別時一定是 true） */
  meetsGenderPref: boolean;
}

export interface TripFilters {
  /** 0＝今天、1＝明天…；all＝不限 */
  day?: number | "all";
  pickup?: PickupId | "all";
  /** 目的地關鍵字 */
  destination?: string;
}

export interface NewTripInput {
  pickup: PickupId;
  destination: string;
  destCoord: Coord | null;
  departAt: string; // ISO 或 datetime-local 字串
  maxMembers: number;
  genderPref: GenderPref;
  note: string;
}

export interface MessageView {
  id: string;
  tripId: string;
  /** null＝系統訊息 */
  senderId: string | null;
  senderNickname: string | null;
  isMine: boolean;
  content: string;
  createdAt: string;
}

export interface ReviewTarget {
  userId: string;
  nickname: string;
  role: MemberRole;
  status: MemberStatus;
  /** 我已經給過的評分；還沒評為 null */
  myRating: { score: number; reason: string | null } | null;
}

export interface MyReport {
  id: string;
  category: string;
  status: ReportStatus;
  decision: string | null;
}

export interface ReportView {
  id: string;
  category: string;
  description: string;
  status: ReportStatus;
  decision: string | null;
  resolvedAt: string | null;
  createdAt: string;
  reporter: { id: string; nickname: string };
  reported: { id: string; nickname: string } | null;
  trip: { id: string; departAt: string; pickup: PickupId; destination: string } | null;
  /** 被回報者的信用紀錄次數（沒有被回報者時為 null） */
  reportedCredits: { noShow: number; leftAfterClose: number } | null;
}

export interface BasicStats {
  /** 開團數 */
  tripCount: number;
  /** 成團率：至少 2 人的團占比（0–1） */
  formedRate: number;
  /** 完成搭乘團數 */
  completedCount: number;
  /** 搭過一次後再使用的人數 */
  returningUsers: number;
}

export interface MyProfile {
  id: string;
  email: string;
  nickname: string | null;
  gender: Gender | null;
  termsAcceptedAt: string | null;
  isAdmin: boolean;
  /** 是否已設定登入密碼（只用來決定要不要提示設定密碼，不影響權限） */
  hasPassword: boolean;
}

// ---- 第二輪共用資料 ----
export type ArrivalMethod = "gps" | "host";

export interface PickupLocation {
  id: PickupId;
  latitude: number;
  longitude: number;
}

export interface RatingSummary {
  userId: string;
  /** 尚無評分時為 null */
  avgScore: number | null;
  ratingCount: number;
}

export interface TripRoutePoint {
  /** bigint 以字串表示，避免前端精度流失 */
  id: string;
  tripId: string;
  latitude: number;
  longitude: number;
  recordedAt: string;
}
