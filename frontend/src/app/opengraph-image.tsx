import { ImageResponse } from "next/og";

export const alt =
  "PostQScan — On-Chain Bitcoin & Ethereum Post-Quantum Exposure Scanner";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background:
            "radial-gradient(circle at 18% 15%, #241354 0%, #0d0d1d 55%, #070711 100%)",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: "rgba(167, 139, 250, 0.16)",
              border: "2px solid rgba(167, 139, 250, 0.6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 22,
              fontWeight: 800,
              color: "#c4b5fd",
            }}
          >
            PQ
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontSize: 28,
                fontWeight: 800,
                letterSpacing: "0.08em",
                color: "#ffffff",
              }}
            >
              POSTQSCAN
            </span>
            <span style={{ fontSize: 16, color: "#c4b5fd" }}>
              Post-Quantum Blockchain Security Scanner
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              fontSize: 54,
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              color: "#ffffff",
              maxWidth: 1020,
            }}
          >
            Is Your Bitcoin or Ethereum Wallet Exposed to Quantum Attacks?
          </div>
          <div
            style={{
              fontSize: 24,
              lineHeight: 1.4,
              color: "#94a3b8",
              maxWidth: 960,
            }}
          >
            Free, open-source, read-only scanner for live BTC &amp; ETH public-key
            exposure, EVM bytecode &amp; EIP-7702 audits, PQC throughput
            simulation, and real NIST ML-DSA / ML-KEM cryptography.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(167, 139, 250, 0.25)",
            paddingTop: 24,
          }}
        >
          <div style={{ display: "flex", gap: 14 }}>
            {[
              "Read-Only • No Wallet Connect",
              "Live Mainnet Data",
              "NIST FIPS 203 & 204",
            ].map((pill) => (
              <div
                key={pill}
                style={{
                  padding: "8px 16px",
                  borderRadius: 999,
                  background: "rgba(167, 139, 250, 0.14)",
                  border: "1px solid rgba(167, 139, 250, 0.4)",
                  color: "#ddd6fe",
                  fontSize: 16,
                  fontWeight: 600,
                }}
              >
                {pill}
              </div>
            ))}
          </div>
          <span style={{ fontSize: 18, color: "#22d3ee", fontWeight: 600 }}>
            postqscan.vercel.app
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
