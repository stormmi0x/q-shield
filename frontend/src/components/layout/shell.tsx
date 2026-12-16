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
  Menu,
  Radar,
  Shield,
  Trophy,
  X,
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
  const [menuOpen, setMenuOpen] = useState(false);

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
    <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-shield-grid">
      <header className="sticky top-0 z-30 w-full border-b border-line bg-canvas/95 backdrop-blur">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          {/* Brand */}
          <div className="flex items-center gap-6">
            <Link href="/" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand/40 bg-brand/15 text-brand sm:h-10 sm:w-10">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <div className="text-base font-bold tracking-[0.14em] text-brand leading-tight sm:text-lg">
                  POSTQSCAN
                </div>
                <div className="hidden text-xs text-slate-400 sm:block">
                  Post-Quantum Security Platform
                </div>
              </div>
            </Link>

            {/* Desktop Nav */}
            <nav className="hidden items-center gap-1 lg:flex">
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

          {/* Right Status + Mobile Menu Button */}
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-sm text-brand xl:inline-flex">
              <Lock className="h-3.5 w-3.5" /> Read-Only
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:px-3.5 sm:text-sm ${
                status === "checking"
                  ? "border-line text-slate-400"
                  : status === "live"
                    ? "border-brand/40 bg-brand/10 text-brand"
                    : "border-warn/40 bg-warn/10 text-warn"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  status === "live"
                    ? "bg-brand"
                    : status === "waking"
                      ? "bg-warn animate-pulse"
                      : "bg-slate-400"
                }`}
              />
              {status === "checking"
                ? "Connecting"
                : status === "live"
                  ? "Live"
                  : "Waking…"}
            </span>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-card text-slate-200 lg:hidden"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Clean Mobile Dropdown Drawer */}
        {menuOpen && (
          <div className="border-t border-line bg-canvas px-4 py-3 lg:hidden">
            <nav className="grid grid-cols-1 gap-1.5">
              {NAV.map(({ href, label, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-base font-medium transition ${
                      active
                        ? "border border-brand/40 bg-brand/15 text-brand"
                        : "text-slate-200 hover:bg-white/5"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-3 flex items-center gap-2 border-t border-line/70 pt-3 text-xs text-brand">
              <Lock className="h-3.5 w-3.5" /> 100% Read-Only Public Data — Never enter private keys
            </div>
          </div>
        )}
      </header>

      <main className="w-full flex-1 px-4 py-5 sm:px-6 sm:py-7 lg:px-8">{children}</main>

      <footer className="mt-8 w-full border-t border-line bg-canvas/80 px-4 py-5 text-xs text-slate-400 sm:px-6 sm:text-sm lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <strong className="text-slate-200">PostQScan</strong> · Open-Source Post-Quantum
            Blockchain Security · Read-only public data.
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://github.com/stormmi0x/q-shield"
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
