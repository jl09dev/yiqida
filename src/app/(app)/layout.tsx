"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Splash, cx } from "@/components/ui";
import { useAuth } from "@/lib/data/auth";
import { getMe, pendingReviewTrips, syncMe, useDemo } from "@/lib/store";

/** 登入後的頁面共用：未登入導到登入頁、未完成初次設定導到設定頁，並顯示底部導覽 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const s = useDemo();
  const router = useRouter();
  const pathname = usePathname();
  const auth = useAuth();
  const me = s ? getMe(s) : undefined;
  const profile = auth.status === "signedIn" ? auth.profile : null;
  const onboarded = !!profile?.termsAcceptedAt;
  // 假資料裡的「我」要跟真實登入者一致，其餘頁面才認得
  const synced = !!s && s.loggedIn && !!me && !!profile && me.email === profile.email && me.nickname === profile.nickname;
  const ready = onboarded && synced;

  useEffect(() => {
    if (auth.status === "signedOut") router.replace("/login");
    else if (profile && !onboarded) router.replace("/onboarding");
    else if (profile && s && !synced)
      syncMe({
        email: profile.email,
        nickname: profile.nickname ?? "",
        gender: profile.gender ?? "female",
        termsAcceptedAt: profile.termsAcceptedAt ?? "",
        isAdmin: profile.isAdmin,
      });
  }, [auth.status, profile, onboarded, synced, s, router]);

  // 伺服器預先渲染時（s 為 null）照樣渲染子頁面，子頁面自己會顯示載入中
  if (s && (!ready || !me)) return <Splash />;

  const hideNav = /^\/trips\/[^/]+\/chat/.test(pathname);
  if (!s || !me) return <main className="flex flex-1 flex-col">{children}</main>;
  const pending = pendingReviewTrips(s).length;

  const tabs = [
    { href: "/", label: "找團", icon: SearchIcon, match: (p: string) => p === "/" || (p.startsWith("/trips/") && p !== "/trips/new") },
    { href: "/trips/new", label: "開團", icon: PlusIcon, match: (p: string) => p === "/trips/new" },
    { href: "/me", label: "我的行程", icon: ListIcon, match: (p: string) => p.startsWith("/me"), dot: pending > 0 },
    ...(me.isAdmin ? [{ href: "/admin", label: "管理", icon: ShieldIcon, match: (p: string) => p.startsWith("/admin") }] : []),
  ];

  return (
    <>
      <main className={cx("flex flex-1 flex-col", !hideNav && "pb-[58px]")}>{children}</main>
      {!hideNav && (
        <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-[480px] border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          {tabs.map((t) => {
            const active = t.match(pathname);
            return (
              <Link
                key={t.href}
                href={t.href}
                className={cx("relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px]", active ? "text-brand" : "text-muted")}
              >
                <t.icon />
                {t.label}
                {"dot" in t && t.dot && <span className="absolute top-1.5 left-1/2 ml-2 h-2 w-2 rounded-full bg-ink" />}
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
