"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { API_URL } from "@/lib/api";

const NAV = [
  { href: "/", label: "Scanner" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/batch", label: "Batch" },
  { href: "/simulator", label: "Simulator" },
  { href: "/chains", label: "8-Chain" },
  { href: "/lab", label: "Crypto Lab" },
  { href: "/library", label: "Library" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [status, setStatus] = useState<"checking" | "live" | "waking">("checking");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    let active = true;
    const ping = () => {
      fetch(`${API_URL}/api/v1/health`)
        .then((r) => {
          if (active) setStatus(r.ok ? "live" : "waking");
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
      <header className="sticky top-0 z-30 w-full border-b border-line bg-canvas/85 backdrop-blur-md">
        <div className="flex h-14 w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
          {/* Clean Brand Mark */}
          <div className="flex items-center gap-8">
            <Link
              href="/"
              onClick={() => setMenuOpen(false)}
              className="inline-flex items-center gap-2.5 text-white"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-xs font-bold tracking-tight text-white">
                PQ
              </span>
              <span className="text-[16px] font-semibold tracking-tight text-white">
                PostQScan
              </span>
            </Link>

            {/* Clean Plain Desktop Nav */}
            <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
              {NAV.map(({ href, label }) => {
                const active = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`rounded-lg px-3 py-1.5 text-sm transition ${
                      active
                        ? "bg-white/[0.07] font-medium text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right Controls: Quiet Status on Desktop, Minimal Hamburger on Mobile */}
          <div className="flex items-center gap-3">
            <span
              className="hidden items-center gap-2 text-xs text-slate-400 lg:inline-flex"
              title="Backend API status"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  status === "live"
                    ? "bg-safe"
                    : status === "waking"
                      ? "bg-warn animate-pulse"
                      : "bg-slate-500"
                }`}
              />
              {status === "checking"
                ? "Connecting"
                : status === "live"
                  ? "Mainnet live"
                  : "Waking API…"}
            </span>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/[0.06] hover:text-white lg:hidden"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Clean Full-Width Mobile Sheet */}
        {menuOpen && (
          <div className="border-t border-line bg-canvas px-4 py-3 lg:hidden">
            <nav className="flex flex-col gap-0.5" aria-label="Mobile navigation">
              {NAV.map(({ href, label }) => {
                const active = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMenuOpen(false)}
                    className={`rounded-lg px-3 py-2.5 text-[15px] transition ${
                      active
                        ? "bg-white/[0.07] font-medium text-white"
                        : "text-slate-300 hover:bg-white/[0.04] hover:text-white"
                    }`}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-slate-400">
              <span>Read-only · Public data</span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${
                    status === "live"
                      ? "bg-safe"
                      : status === "waking"
                        ? "bg-warn animate-pulse"
                        : "bg-slate-500"
                  }`}
                />
                {status === "live" ? "API live" : status === "waking" ? "Waking…" : "Connecting"}
              </span>
            </div>
          </div>
        )}
      </header>

      <main className="w-full flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10">
        {children}
      </main>

      <footer className="mt-10 w-full border-t border-line px-4 py-6 text-xs text-slate-500 sm:px-6 lg:px-10">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-medium text-slate-300">PostQScan</span> — Independent, read-only
            post-quantum blockchain exposure scanner.
          </div>
          <div className="flex items-center gap-4">
            <a
              href="https://github.com/stormmi0x/q-shield"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-white"
            >
              GitHub
            </a>
            <a
              href={`${API_URL}/docs`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-white"
            >
              API Docs
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
