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
    <html lang="zh-Hant-TW" className="h-full antialiased">
      <body className="min-h-full">
        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-canvas pt-7 shadow-sm">
          <DemoBanner />
          <Suspense fallback={<Splash />}>{children}</Suspense>
        </div>
        <Toaster />
      </body>
    </html>
  );
}
