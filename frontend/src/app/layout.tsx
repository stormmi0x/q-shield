import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Shell } from "@/components/layout/shell";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "Q-Shield — On-Chain Quantum Exposure & Smart Contract Crypto Scanner",
  description:
    "Free, open-source, read-only scanner that checks live Bitcoin & Ethereum wallets and EVM smart contracts for quantum public-key exposure, simulates PQC protocol impact, and runs real NIST ML-DSA & ML-KEM cryptography.",
  openGraph: {
    title: "Q-Shield — Check If Your Crypto Wallet Is Exposed to Quantum Attacks",
    description:
      "Live read-only Bitcoin & Ethereum quantum public-key exposure scanner, EVM bytecode precompile auditor, PQC simulator, and NIST ML-DSA/ML-KEM lab.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Q-Shield — On-Chain Quantum Exposure Scanner",
    description:
      "Read-only Bitcoin & Ethereum quantum exposure scanner + EVM bytecode auditor + live NIST ML-DSA/ML-KEM lab.",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
