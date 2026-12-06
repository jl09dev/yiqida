import { ImageResponse } from "next/og";

/**
 * 連結預覽圖（LINE、Messenger 等貼上網址時顯示）。全站共用一張，不含任何行程資訊。
 * ImageResponse 內建字型沒有中文，因此從 Google Fonts 下載只含這幾個字的思源黑體；下載失敗時改用英文版面。
 */

export const alt = "一起搭｜政大同學計程車共乘";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TITLE = "一起搭";
const SUBTITLE = "政大同學計程車共乘";
const TAGLINE = "用政大信箱登入，一起分攤車資";

async function loadChineseFont(text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (
      await fetch(`https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@700&text=${encodeURIComponent(text)}`)
    ).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!url) return null;
    const res = await fetch(url);
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export default async function OpengraphImage() {
  const font = await loadChineseFont(`搭${TITLE}${SUBTITLE}${TAGLINE}`);
  const [title, subtitle, tagline] = font ? [TITLE, SUBTITLE, TAGLINE] : ["Yiqida", "NCCU taxi sharing", "Sign in with your NCCU email"];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 96px",
          background: "#18181b",
          color: "white",
          fontFamily: font ? "Noto Sans TC" : undefined,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
          <div
            style={{
              width: 150,
              height: 150,
              borderRadius: 36,
              background: "white",
              color: "#18181b",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 96,
              fontWeight: 700,
            }}
          >
            {font ? "搭" : "Y"}
          </div>
          <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: 4 }}>{title}</div>
        </div>
        <div style={{ marginTop: 48, fontSize: 52, fontWeight: 700 }}>{subtitle}</div>
        <div style={{ marginTop: 20, fontSize: 40, color: "#a1a1aa" }}>{tagline}</div>
      </div>
    ),
    {
      ...size,
      fonts: font ? [{ name: "Noto Sans TC", data: font, weight: 700, style: "normal" }] : undefined,
    },
  );
}
