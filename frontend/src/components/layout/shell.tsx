"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, Cpu, FlaskConical, Globe2, Layers, Lock, Radar, Shield } from "lucide-react";
import { fetchHealth } from "@/lib/api";

const NAV = [
  { href: "/", label: "Address & Contract Scanner", icon: Radar },
  { href: "/batch", label: "Batch Treasury", icon: Layers },
  { href: "/simulator", label: "Protocol Simulator", icon: Cpu },
  { href: "/chains", label: "8-Chain Readiness", icon: Globe2 },
  { href: "/lab", label: "Crypto Lab", icon: FlaskConical },
  { href: "/library", label: "Research Library", icon: BookOpen },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    fetchHealth()
      .then(() => setOnline(true))
      .catch(() => setOnline(false));
  }, []);

  return (
    <div className="min-h-screen w-full bg-shield-grid">
      <header className="sticky top-0 z-30 w-full border-b border-line bg-canvas/95 backdrop-blur">
        <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/" className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/40 bg-brand/15 text-brand">
                <Shield className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-[0.18em] text-brand">Q-SHIELD</div>
                <div className="text-[11px] text-slate-500">Post-Quantum Security Platform</div>
              </div>
            </Link>

            <nav className="flex flex-wrap items-center gap-1">
              {NAV.map(({ href, label, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "border border-brand/40 bg-brand/15 text-brand"
                        : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full border border-brand/30 bg-brand/10 px-2.5 py-0.5 text-brand">
              <Lock className="h-3 w-3" /> Read-Only Public Data
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 ${
                online === null
                  ? "border-line text-slate-500"
                  : online
                    ? "border-brand/40 bg-brand/10 text-brand"
                    : "border-warn/40 bg-warn/10 text-warn"
              }`}
            >
              {online === null ? "Checking API..." : online ? "API Live" : "API Offline"}
            </span>
          </div>
        </div>
      </header>
      <main className="w-full px-4 py-6 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
