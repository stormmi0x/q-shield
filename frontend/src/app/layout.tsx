import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Shell } from "@/components/layout/shell";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
  "https://q-shield-nine.vercel.app";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#071014",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Q-Shield",
  title: {
    default: "Q-Shield — On-Chain Quantum Exposure & Smart Contract Crypto Scanner",
    template: "%s | Q-Shield",
  },
  description:
    "Free, open-source, read-only scanner that checks live Bitcoin & Ethereum wallets and EVM smart contracts for quantum public-key exposure, simulates PQC protocol impact, and runs real NIST ML-DSA & ML-KEM cryptography.",
  keywords: [
    "Q-Shield",
    "quantum crypto scanner",
    "Bitcoin quantum exposure",
    "Ethereum quantum risk",
    "post-quantum cryptography",
    "NIST ML-DSA",
    "NIST ML-KEM",
    "EIP-7702 audit",
    "secp256k1 quantum vulnerability",
    "blockchain quantum readiness",
  ],
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google:
      process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ||
      "Kb8Td6Pk0gF42VNDnOxEanV9naAePk7xoegn4-KJsxk",
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : undefined,
  },
  openGraph: {
    title: "Q-Shield — Check If Your Crypto Wallet Is Exposed to Quantum Attacks",
    description:
      "Live read-only Bitcoin & Ethereum quantum public-key exposure scanner, EVM bytecode precompile auditor, PQC simulator, and NIST ML-DSA/ML-KEM lab.",
    url: SITE_URL,
    siteName: "Q-Shield",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Q-Shield — On-Chain Quantum Exposure Scanner",
    description:
      "Read-only Bitcoin & Ethereum quantum exposure scanner + EVM bytecode auditor + live NIST ML-DSA/ML-KEM lab.",
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Q-Shield",
  alternateName: "Q-Shield Post-Quantum Crypto Scanner",
  url: SITE_URL,
  applicationCategory: "SecurityApplication",
  operatingSystem: "Any",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  description:
    "Free, open-source, read-only scanner that checks live Bitcoin and Ethereum wallets and EVM smart contracts for quantum public-key exposure and benchmarks NIST ML-DSA and ML-KEM post-quantum cryptography.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
