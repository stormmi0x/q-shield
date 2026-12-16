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
          background: "linear-gradient(135deg, #06221b 0%, #0a1418 100%)",
          border: "2px solid #10b981",
          color: "#34d399",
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
