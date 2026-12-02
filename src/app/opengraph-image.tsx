import { ImageResponse } from "next/og";

export const alt = "SplitWeiss — Don't split wise. Split Weiss.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social share image for the app (also inherited by pages without their own). */
export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 24,
        background: "#ffffff",
        color: "#0a0a0a",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ fontSize: 88, fontWeight: 700 }}>SplitWeiss</div>
      <div style={{ fontSize: 40, color: "#525252" }}>Don&apos;t split wise. Split Weiss.</div>
    </div>,
    size
  );
}
