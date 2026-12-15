"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookOpen,
  Cpu,
  ExternalLink,
  FlaskConical,
  Globe2,
  Layers,
  Lock,
  Radar,
  Shield,
  Trophy,
} from "lucide-react";
import { API_URL, fetchHealth } from "@/lib/api";

const NAV = [
  { href: "/", label: "Scanner", icon: Radar },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { href: "/batch", label: "Batch Treasury", icon: Layers },
  { href: "/simulator", label: "Simulator", icon: Cpu },
  { href: "/chains", label: "8-Chain Readiness", icon: Globe2 },
  { href: "/lab", label: "Crypto Lab", icon: FlaskConical },
  { href: "/library", label: "Library", icon: BookOpen },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [status, setStatus] = useState<"checking" | "live" | "waking">("checking");

  useEffect(() => {
    let active = true;
    const ping = () => {
      fetchHealth()
        .then(() => {
          if (active) setStatus("live");
        })
        .catch(() => {
          if (active) setStatus("waking");
        });
    };
    ping();
    const retry = setTimeout(() => {
      if (active) ping();
    }, 8000);
    return () => {
      active = false;
      clearTimeout(retry);
    };
  }, []);

  return (
    <div className="flex min-h-screen w-full flex-col bg-shield-grid">
      <header className="sticky top-0 z-30 w-full border-b border-line bg-canvas/95 backdrop-blur">
        <div className="flex w-full flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/" className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand/40 bg-brand/15 text-brand">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <div className="text-lg font-bold tracking-[0.16em] text-brand leading-tight">
                  Q-SHIELD
                </div>
                <div className="text-xs text-slate-400">Post-Quantum Security Platform</div>
              </div>
            </Link>

            <nav className="flex flex-wrap items-center gap-1.5">
              {NAV.map(({ href, label, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[15px] font-medium transition ${
                      active
                        ? "border border-brand/40 bg-brand/15 text-brand"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand/10 px-3.5 py-1 text-brand">
              <Lock className="h-3.5 w-3.5" /> Read-Only Public Data
            </span>
            <span
              className={`rounded-full border px-3.5 py-1 font-medium ${
                status === "checking"
                  ? "border-line text-slate-400"
                  : status === "live"
                    ? "border-brand/40 bg-brand/10 text-brand"
                    : "border-warn/40 bg-warn/10 text-warn"
              }`}
            >
              {status === "checking"
                ? "Connecting..."
                : status === "live"
                  ? "API Live"
                  : "Waking Free Server…"}
            </span>
          </div>
        </div>
      </header>

      <main className="w-full flex-1 px-5 py-7 sm:px-8">{children}</main>

      <footer className="mt-10 w-full border-t border-line bg-canvas/80 px-5 py-5 text-sm text-slate-400 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <strong className="text-slate-200">Q-Shield</strong> · Open-Source Post-Quantum
            Blockchain Security Platform · Never enter private keys or seed phrases.
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://github.com/abinSTORM/q-shield"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-300 hover:text-brand"
            >
              GitHub <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={`${API_URL}/docs`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-300 hover:text-cyan"
            >
              API Docs <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
