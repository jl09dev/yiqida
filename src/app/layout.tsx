import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { DemoBanner } from "@/components/DemoBanner";
import { Splash, Toaster } from "@/components/ui";
import "./globals.css";

/**
 * 連結預覽圖要用完整網址，LINE 才抓得到：正式環境用正式網域，Vercel 預覽環境用該次部署網址，本機用 localhost。
 */
const SITE_URL =
  process.env.VERCEL_ENV === "production"
    ? "https://yiqida.vercel.app"
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : `http://localhost:${process.env.PORT ?? 3000}`;

const SHARE_TITLE = "一起搭｜政大同學計程車共乘";
const SHARE_DESCRIPTION = "用政大信箱登入，一起分攤車資";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "一起搭",
  description: "政大學生計程車共乘媒合",
  // 全站共用的分享預覽，不放任何行程的目的地或時間；預覽圖見 opengraph-image.tsx
  openGraph: {
    title: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
    siteName: "一起搭",
    locale: "zh_TW",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#18181b",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant-TW" className="h-full antialiased" data-dev-login={process.env.NEXT_PUBLIC_DEV_LOGIN === "true" ? "true" : undefined}>
      <body className="min-h-full">
        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-canvas pt-(--banner-h) shadow-sm">
          <DemoBanner />
          <Suspense fallback={<Splash />}>{children}</Suspense>
        </div>
        <Toaster />
      </body>
    </html>
  );
}
