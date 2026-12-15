import type { Metadata } from "next";
import "./globals.css";
import { Shell } from "@/components/layout/shell";

export const metadata: Metadata = {
  title: "Q-Shield — On-Chain Quantum Exposure Scanner",
  description:
    "Read-only Bitcoin & Ethereum quantum public-key exposure scanner, PQC block-size simulator, and NIST cryptography lab.",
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
