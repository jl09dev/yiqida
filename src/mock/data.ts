/**
 * Demo 用假資料。之後接上 Supabase 時，這個檔案整個換成資料庫查詢即可。
 * 型別與欄位對應 docs/spec.md「資料表設計」。
 */

export type Gender = "male" | "female";
export type GenderPref = "any" | "same";
export type TripStatus = "recruiting" | "closed" | "departed" | "completed" | "cancelled";
export type MemberStatus = "joined" | "left" | "completed" | "no_show";
export type PickupId = "zq10" | "main_gate" | "shanju";

export interface Profile {
  id: string;
  email: string;
  nickname: string;
  gender: Gender | null;
  termsAcceptedAt: string | null;
  isAdmin: boolean;
}

export interface Trip {
  id: string;
  hostId: string;
  pickup: PickupId;
  destination: string;
  /** 下車位置座標，開團時在地圖上點選 */
  destCoord?: [number, number] | null;
  departAt: string; // ISO
  maxMembers: number; // 2–4，含主揪
  genderPref: GenderPref;
  note: string;
  status: TripStatus;
  createdAt: string;
}

export interface TripMember {
  tripId: string;
  userId: string;
  role: "host" | "member";
  status: MemberStatus;
  joinedAt: string;
  leftAt: string | null;
}

export interface Message {
  id: string;
  tripId: string;
  senderId: string | null; // null = 系統訊息
  content: string;
  createdAt: string;
}

export interface Rating {
  id: string;
  tripId: string;
  raterId: string;
  rateeId: string;
  score: number; // 1–5
  reason: string | null;
  createdAt: string;
}

export interface CreditEvent {
  id: string;
  userId: string;
  tripId: string;
  type: "left_after_close" | "no_show";
  createdAt: string;
}

export interface Report {
  id: string;
  tripId: string;
  reporterId: string;
  reportedId: string | null;
  category: string;
  description: string;
  status: "pending" | "resolved";
  decision: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface DemoData {
  profiles: Profile[];
  trips: Trip[];
  members: TripMember[];
  messages: Message[];
  ratings: Rating[];
  credits: CreditEvent[];
  reports: Report[];
}

// ---- 固定選項 ----

export const PICKUPS: { id: PickupId; label: string; short: string; hint?: string }[] = [
  { id: "zq10", label: "自強十舍門口", short: "自十", hint: "地圖 C92" },
  { id: "main_gate", label: "正門", short: "正門" },
  { id: "shanju", label: "山居", short: "山居" },
];

export const DESTINATION_QUICK = ["公館", "臺北車站", "信義"];

export const LOW_SCORE_REASONS = ["未到場", "嚴重遲到", "態度不佳", "未依約分攤費用", "其他"];

export const REPORT_CATEGORIES = ["未到場", "遲到", "不當言行或騷擾", "費用糾紛", "安全疑慮", "其他"];

export const MAX_ADVANCE_DAYS = 7;
export const MAX_MEMBERS = 4;

/** 目前登入者在 demo 中固定使用這個 id */
export const ME = "me";

// ---- 假資料 ----

export function createSeed(now: number): DemoData {
  const iso = (t: number) => new Date(t).toISOString();
  const H = 3600_000;
  const D = 24 * H;
  const round10 = (t: number) => Math.ceil(t / (10 * 60_000)) * 10 * 60_000;
  const dayAt = (offsetDays: number, h: number, m: number) => {
    const d = new Date(now + offsetDays * D);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };

  const profiles: Profile[] = [
    { id: "u_ruoqing", email: "110301001@nccu.edu.tw", nickname: "若晴", gender: "female", termsAcceptedAt: iso(now - 20 * D), isAdmin: false },
    { id: "u_azhe", email: "111207032@nccu.edu.tw", nickname: "阿哲", gender: "male", termsAcceptedAt: iso(now - 18 * D), isAdmin: false },
    { id: "u_pinyu", email: "112102044@nccu.edu.tw", nickname: "品妤", gender: "female", termsAcceptedAt: iso(now - 15 * D), isAdmin: false },
    { id: "u_zixiang", email: "109405017@nccu.edu.tw", nickname: "子翔", gender: "male", termsAcceptedAt: iso(now - 12 * D), isAdmin: false },
    { id: "u_boyu", email: "111306020@nccu.edu.tw", nickname: "柏宇", gender: "male", termsAcceptedAt: iso(now - 10 * D), isAdmin: false },
    { id: "u_yiting", email: "112501008@nccu.edu.tw", nickname: "依婷", gender: "female", termsAcceptedAt: iso(now - 9 * D), isAdmin: false },
  ];

  const trips: Trip[] = [
    { id: "t1", hostId: "u_ruoqing", pickup: "zq10", destination: "臺北車站", departAt: iso(dayAt(1, 8, 30)), maxMembers: 4, genderPref: "any", note: "要趕 9:10 的高鐵，會準時出發喔！", status: "recruiting", createdAt: iso(now - 5 * H) },
    { id: "t2", hostId: "u_azhe", pickup: "main_gate", destination: "公館", departAt: iso(round10(now + 3 * H)), maxMembers: 4, genderPref: "same", note: "", status: "recruiting", createdAt: iso(now - 2 * H) },
    { id: "t3", hostId: "u_pinyu", pickup: "shanju", destination: "信義", departAt: iso(dayAt(2, 18, 0)), maxMembers: 4, genderPref: "any", note: "去信義看展～", status: "recruiting", createdAt: iso(now - 26 * H) },
    { id: "t4", hostId: "u_zixiang", pickup: "zq10", destination: "松山機場", departAt: iso(dayAt(3, 6, 40)), maxMembers: 3, genderPref: "any", note: "有一個 24 吋行李箱", status: "recruiting", createdAt: iso(now - 8 * H) },
    { id: "t5", hostId: "u_yiting", pickup: "main_gate", destination: "臺北車站", departAt: iso(dayAt(1, 13, 0)), maxMembers: 3, genderPref: "any", note: "", status: "closed", createdAt: iso(now - 30 * H) },
    { id: "t6", hostId: ME, pickup: "zq10", destination: "臺北車站", departAt: iso(dayAt(1, 17, 20)), maxMembers: 4, genderPref: "any", note: "週末回家，車站東三門下車", status: "recruiting", createdAt: iso(now - 20 * H) },
    { id: "t7", hostId: "u_azhe", pickup: "main_gate", destination: "公館", departAt: iso(dayAt(-1, 19, 30)), maxMembers: 3, genderPref: "any", note: "", status: "completed", createdAt: iso(now - 3 * D) },
    { id: "t8", hostId: "u_pinyu", pickup: "shanju", destination: "信義", departAt: iso(dayAt(-6, 12, 0)), maxMembers: 4, genderPref: "any", note: "", status: "completed", createdAt: iso(now - 8 * D) },
  ];

  const m = (tripId: string, userId: string, role: "host" | "member", status: MemberStatus, joinedAt: number): TripMember => ({
    tripId, userId, role, status, joinedAt: iso(joinedAt), leftAt: null,
  });

  const members: TripMember[] = [
    m("t1", "u_ruoqing", "host", "joined", now - 5 * H),
    m("t1", "u_boyu", "member", "joined", now - 4 * H),
    m("t2", "u_azhe", "host", "joined", now - 2 * H),
    m("t2", "u_zixiang", "member", "joined", now - 90 * 60_000),
    m("t2", "u_boyu", "member", "joined", now - 60 * 60_000),
    m("t3", "u_pinyu", "host", "joined", now - 26 * H),
    m("t3", "u_ruoqing", "member", "joined", now - 25 * H),
    m("t3", "u_yiting", "member", "joined", now - 20 * H),
    m("t3", "u_azhe", "member", "joined", now - 10 * H),
    m("t4", "u_zixiang", "host", "joined", now - 8 * H),
    m("t5", "u_yiting", "host", "joined", now - 30 * H),
    m("t5", "u_pinyu", "member", "joined", now - 28 * H),
    m("t5", "u_zixiang", "member", "joined", now - 27 * H),
    m("t6", ME, "host", "joined", now - 20 * H),
    m("t6", "u_boyu", "member", "joined", now - 18 * H),
    m("t6", "u_ruoqing", "member", "joined", now - 6 * H),
    m("t7", "u_azhe", "host", "completed", now - 3 * D),
    m("t7", ME, "member", "completed", now - 3 * D + H),
    m("t7", "u_yiting", "member", "completed", now - 2 * D),
    m("t8", "u_pinyu", "host", "completed", now - 8 * D),
    m("t8", ME, "member", "completed", now - 7 * D),
    m("t8", "u_zixiang", "member", "no_show", now - 7 * D),
  ];

  let mid = 0;
  const msg = (tripId: string, senderId: string | null, content: string, t: number): Message => ({
    id: `m${++mid}`, tripId, senderId, content, createdAt: iso(t),
  });

  const messages: Message[] = [
    msg("t1", null, "行程已建立", now - 5 * H),
    msg("t1", "u_ruoqing", "大家好～明天 8:25 在自十門口集合！", now - 5 * H + 60_000),
    msg("t1", null, "柏宇 加入了行程", now - 4 * H),
    msg("t1", "u_boyu", "收到", now - 4 * H + 60_000),
    msg("t6", null, "行程已建立", now - 20 * H),
    msg("t6", null, "柏宇 加入了行程", now - 18 * H),
    msg("t6", "u_boyu", "請問會走市民大道嗎？", now - 18 * H + 120_000),
    msg("t6", null, "若晴 加入了行程", now - 6 * H),
    msg("t6", "u_ruoqing", "我可能會晚 2 分鐘，先說聲抱歉", now - 6 * H + 60_000),
    msg("t7", null, "行程已建立", now - 3 * D),
    msg("t7", "u_azhe", "我叫好車了，車牌 ABC-1234", dayAt(-1, 19, 25)),
    msg("t7", null, "行程已完成，記得互評喔", dayAt(-1, 20, 10)),
    msg("t8", null, "行程已完成，記得互評喔", dayAt(-6, 12, 45)),
  ];

  const ratings: Rating[] = [
    { id: "r1", tripId: "t8", raterId: ME, rateeId: "u_pinyu", score: 5, reason: null, createdAt: iso(dayAt(-6, 14, 0)) },
    { id: "r2", tripId: "t8", raterId: ME, rateeId: "u_zixiang", score: 1, reason: "未到場", createdAt: iso(dayAt(-6, 14, 0)) },
    { id: "r3", tripId: "t8", raterId: "u_pinyu", rateeId: ME, score: 5, reason: null, createdAt: iso(dayAt(-6, 15, 0)) },
  ];

  const credits: CreditEvent[] = [
    { id: "c1", userId: "u_zixiang", tripId: "t8", type: "no_show", createdAt: iso(dayAt(-6, 12, 45)) },
  ];

  const reports: Report[] = [
    { id: "rp1", tripId: "t8", reporterId: "u_pinyu", reportedId: "u_zixiang", category: "未到場", description: "等了 10 分鐘都沒出現，訊息也沒回。", status: "pending", decision: null, resolvedAt: null, createdAt: iso(dayAt(-6, 13, 0)) },
    { id: "rp2", tripId: "t7", reporterId: "u_yiting", reportedId: null, category: "費用糾紛", description: "下車後對分攤金額有誤會，後來有講開。", status: "resolved", decision: "已聯繫雙方確認，屬誤會，不另處理。", resolvedAt: iso(dayAt(-1, 22, 0)), createdAt: iso(dayAt(-1, 20, 30)) },
  ];

  const withCoords = trips.map((t) => ({ ...t, destCoord: placeOf(t.destination)?.coord ?? null }));

  return { profiles, trips: withCoords, members, messages, ratings, credits, reports };
}

// ---- 地圖 ----

/** 政大（地圖中心參考點） */
export const NCCU_COORD: [number, number] = [24.9869, 121.5762];

/**
 * 已知地點的座標。目的地文字只要包含地點名稱（例如「臺北車站東三門」包含「臺北車站」）
 * 就能自動帶入座標（快選與假資料用）；其他目的地由開團者在地圖上點選。
 */
export const KNOWN_PLACES: { name: string; aliases?: string[]; coord: [number, number] }[] = [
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
