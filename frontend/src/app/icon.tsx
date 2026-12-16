import { ImageResponse } from "next/og";

export const size = {
  width: 32,
  height: 32,
};

export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 8,
          background: "#6366f1",
          border: "none",
          color: "#ffffff",
          fontSize: 14,
          fontWeight: 800,
          fontFamily: "sans-serif",
        }}
      >
        PQ
      </div>
    ),
    { ...size }
  );
}
