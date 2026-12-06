"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Splash, cx, toast } from "@/components/ui";
import { dismissPasswordOffer, safeNextPath, shouldOfferPassword, useAuth, withNext } from "@/lib/data/auth";
import { useData, useHydrated } from "@/lib/data/hooks";
import { useAppNotifications, useChatUnreadCount, useTripUnreadCount } from "@/lib/data/notifications";
import { pendingReviewTrips } from "@/lib/data/reviews";

/** 登入後的頁面共用：未登入導到登入頁、未完成初次設定導到設定頁，並顯示底部導覽 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useHydrated();
  const auth = useAuth();
  const me = auth.status === "signedIn" ? auth.profile : null;
  const onboarded = !!me?.termsAcceptedAt;
  useAppNotifications(onboarded && me ? me.id : null, pathname, (notice) => {
    toast(notice.text, { position: "top", href: notice.href });
  });
  // 紅點分開：「聊天」只算新訊息；「我的行程」只算申請、核准結果、行程狀態變更
  const chatUnread = useChatUnreadCount();
  const tripUnread = useTripUnreadCount();
  const pendingData = useData(() => (me ? pendingReviewTrips() : Promise.resolve({ ok: true as const, trips: [] })), [me?.id]);
  // 剛用驗證碼登入、還沒有密碼：提示設定密碼（這個分頁只提示一次，可略過）
  const [passwordOffer, setPasswordOffer] = useState(shouldOfferPassword);

  useEffect(() => {
    // 帶上原本的網址（含 query string），登入或完成初次設定後回到這裡（例如別人分享的邀請連結）
    const here = safeNextPath(window.location.pathname + window.location.search);
    if (auth.status === "signedOut") router.replace(withNext("/login", here));
    else if (me && !onboarded) router.replace(withNext("/onboarding", here));
  }, [auth.status, me, onboarded, router]);

  // 伺服器預先渲染時照樣渲染子頁面（子頁面自己會顯示載入中）；瀏覽器端等登入狀態確定才顯示
  if (!hydrated) return <main className="flex flex-1 flex-col">{children}</main>;
  if (!me || !onboarded) return <Splash />;

  const hideNav = /^\/trips\/[^/]+\/chat/.test(pathname);
  const pending = pendingData.data?.trips.length ?? 0;
  const showPasswordOffer = passwordOffer && !me.hasPassword && !hideNav && pathname !== "/password";
  const closePasswordOffer = () => {
    dismissPasswordOffer();
    setPasswordOffer(false);
  };

  const tabs = [
    { href: "/", label: "找團", icon: SearchIcon, match: (p: string) => p === "/" || (p.startsWith("/trips/") && p !== "/trips/new") },
    { href: "/trips/new", label: "開團", icon: PlusIcon, match: (p: string) => p === "/trips/new" },
    { href: "/chats", label: "聊天", icon: ChatIcon, match: (p: string) => p.startsWith("/chats"), unread: chatUnread },
    { href: "/me", label: "我的行程", icon: ListIcon, match: (p: string) => p.startsWith("/me"), unread: tripUnread, dot: pending > 0 },
    ...(me.isAdmin ? [{ href: "/admin", label: "管理", icon: ShieldIcon, match: (p: string) => p.startsWith("/admin") }] : []),
  ];

  return (
    <>
      <main className={cx("flex flex-1 flex-col", !hideNav && "pb-[58px]")}>{children}</main>
      {showPasswordOffer && (
        <div className="fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-[480px] px-3 pb-2">
          <div className="flex items-center gap-3 rounded-2xl bg-brand px-4 py-3 text-white shadow-lg">
            <p className="min-w-0 flex-1 text-sm leading-snug">設定密碼，下次登入不用再收驗證碼</p>
            <Link href="/password" onClick={closePasswordOffer} className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-ink">
              設定
            </Link>
            <button type="button" onClick={closePasswordOffer} className="shrink-0 text-sm text-white/70" aria-label="之後再說">
              之後
            </button>
          </div>
        </div>
      )}
      {!hideNav && (
        <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-[480px] border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          {tabs.map((t) => {
            const active = t.match(pathname);
            const count = "unread" in t ? (t.unread ?? 0) : 0;
            return (
              <Link
                key={t.href}
                href={t.href}
                className={cx("relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px]", active ? "text-brand" : "text-muted")}
              >
                <t.icon />
                {t.label}
                {count > 0 ? (
                  <span
                    aria-label={t.href === "/chats" ? `${count} 則未讀訊息` : `${count} 則行程通知`}
                    className="absolute top-0.5 left-1/2 ml-2 flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] text-white"
                  >
                    {count > 99 ? "99+" : count}
                  </span>
                ) : "dot" in t && t.dot && <span aria-label="有待互評行程" className="absolute top-1.5 left-1/2 ml-2 h-2 w-2 rounded-full bg-ink" />}
              </Link>
            );
          })}
        </nav>
      )}
    </>
  );
}

const iconProps = { viewBox: "0 0 24 24", className: "h-6 w-6", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

function SearchIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
    </svg>
  );
}
function PlusIcon() {
  return (
    <svg {...iconProps}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <path d="M12 8.5v7M8.5 12h7" />
    </svg>
  );
}
function ChatIcon() {
  return (
    <svg {...iconProps}>
      <path d="M20 11.5c0 4-3.6 7-8 7-1.2 0-2.3-.2-3.3-.6L4 19.5l1.3-3.6C4.5 14.7 4 13.2 4 11.5c0-4 3.6-7 8-7s8 3 8 7Z" />
    </svg>
  );
}
function ListIcon() {
  return (
    <svg {...iconProps}>
      <path d="M8 6.5h11M8 12h11M8 17.5h11" />
      <circle cx="4.5" cy="6.5" r=".8" fill="currentColor" />
      <circle cx="4.5" cy="12" r=".8" fill="currentColor" />
      <circle cx="4.5" cy="17.5" r=".8" fill="currentColor" />
    </svg>
  );
}
function ShieldIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 3 5 6v5.5c0 4.2 2.9 7.8 7 9 4.1-1.2 7-4.8 7-9V6l-7-3Z" />
    </svg>
  );
}
