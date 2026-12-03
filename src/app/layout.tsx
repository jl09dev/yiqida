import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { DemoBanner } from "@/components/DemoBanner";
import { Splash, Toaster } from "@/components/ui";
import "./globals.css";

export const metadata: Metadata = {
  title: "一起搭",
  description: "政大學生計程車共乘媒合",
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
