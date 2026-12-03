import { ImageResponse } from "next/og";

export function generateImageMetadata() {
  return [192, 512].map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType: "image/png",
  }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const size = String(await id) === "192" ? 192 : 512;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#18181b", color: "white", fontSize: size * 0.6, fontWeight: 700 }}>搭</div>,
    { width: size, height: size },
  );
}
