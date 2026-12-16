"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, RefreshCw, ShieldAlert, ShieldCheck, Trophy } from "lucide-react";
import { fetchLeaderboard, type LeaderboardResponse } from "@/lib/api";

export default function LeaderboardPage() {
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    fetchLeaderboard()
      .then(setData)
      .catch((e: Error) => setError(e.message || "Failed to load leaderboard"))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  return (
    <div className="w-full space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-medium text-brand sm:text-sm">
            <Trophy className="h-4 w-4" /> Live Mainnet Watchlist
          </div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Public Treasuries &amp; Famous Wallets
          </h1>
          <p className="text-sm text-slate-300 sm:text-base">
            Live read-only audit of famous Bitcoin &amp; Ethereum wallets and contracts. Tap any
            entry to inspect its full breakdown.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-card px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-brand disabled:opacity-50 sm:w-auto"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center gap-3 rounded-2xl border border-brand/30 bg-card p-5 text-sm text-slate-200 sm:text-base">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span>Scanning live Bitcoin &amp; Ethereum mainnet addresses…</span>
        </div>
      ) : (
        data && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-line bg-card p-4">
                <div className="text-xs text-slate-400 sm:text-sm">Tracked</div>
                <div className="mt-1 font-mono text-2xl font-bold text-white sm:text-3xl">
                  {data.total_entries}
                </div>
              </div>
              <div className="rounded-xl border border-danger/30 bg-card p-4">
                <div className="text-xs text-slate-400 sm:text-sm">Exposed Keys</div>
                <div className="mt-1 font-mono text-2xl font-bold text-danger sm:text-3xl">
                  {data.exposed_count}
                </div>
              </div>
              <div className="rounded-xl border border-brand/30 bg-card p-4">
                <div className="text-xs text-slate-400 sm:text-sm">Hash-Protected</div>
                <div className="mt-1 font-mono text-2xl font-bold text-brand sm:text-3xl">
                  {data.hash_protected_count}
                </div>
              </div>
              <div className="rounded-xl border border-cyan/30 bg-card p-4">
                <div className="text-xs text-slate-400 sm:text-sm">Contracts</div>
                <div className="mt-1 font-mono text-2xl font-bold text-cyan sm:text-3xl">
                  {data.contract_count}
                </div>
              </div>
            </div>

            {/* Mobile Card List (clean on iOS!) */}
            <div className="space-y-3 md:hidden">
              {data.entries.map((entry) => (
                <div
                  key={entry.address}
                  className="space-y-2.5 rounded-2xl border border-line bg-card p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white">{entry.label}</div>
                      <div className="mt-0.5 truncate font-mono text-xs text-slate-400">
                        {entry.address}
                      </div>
                    </div>
                    <span className="shrink-0 rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] uppercase text-slate-300">
                      {entry.chain}
                    </span>
                  </div>
                  {entry.ok && entry.scan ? (
                    <>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-slate-200">
                          {entry.scan.balance_native.toLocaleString(undefined, {
                            maximumFractionDigits: 4,
                          })}{" "}
                          {entry.scan.balance_unit}
                        </span>
                        <span className="font-mono font-bold text-white">
                          Score {entry.scan.exposure_score}/100
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-t border-line/60 pt-2.5 text-xs">
                        {entry.scan.pubkey_exposed_on_chain ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-danger">
                            <ShieldAlert className="h-4 w-4" /> Exposed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-brand">
                            <ShieldCheck className="h-4 w-4" /> Protected / Contract
                          </span>
                        )}
                        <Link
                          href={`/?address=${encodeURIComponent(entry.address)}`}
                          className="inline-flex items-center gap-1 font-semibold text-cyan"
                        >
                          Inspect <ArrowRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-warn">{entry.error ?? "Unavailable"}</div>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto rounded-2xl border border-line bg-card p-5 md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-slate-400">
                  <tr>
                    <th className="py-3 pr-4">Entity / Wallet</th>
                    <th className="py-3 pr-4">Chain</th>
                    <th className="py-3 pr-4">Type</th>
                    <th className="py-3 pr-4">Live Balance</th>
                    <th className="py-3 pr-4">Public Key Status</th>
                    <th className="py-3 pr-4">Score</th>
                    <th className="py-3">Full Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {data.entries.map((entry) => (
                    <tr key={entry.address} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 pr-4">
                        <div className="font-semibold text-white">{entry.label}</div>
                        <div className="font-mono text-xs text-slate-400">{entry.address}</div>
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-xs uppercase text-slate-300">
                        {entry.chain}
                      </td>
                      {entry.ok && entry.scan ? (
                        <>
                          <td className="py-3.5 pr-4 text-slate-300">{entry.scan.address_type}</td>
                          <td className="py-3.5 pr-4 font-mono text-slate-100">
                            {entry.scan.balance_native.toLocaleString(undefined, {
                              maximumFractionDigits: 4,
                            })}{" "}
                            {entry.scan.balance_unit}
                          </td>
                          <td className="py-3.5 pr-4">
                            {entry.scan.pubkey_exposed_on_chain ? (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-danger">
                                <ShieldAlert className="h-4 w-4" /> Exposed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-brand">
                                <ShieldCheck className="h-4 w-4" /> Protected / Contract
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 pr-4 font-mono font-bold text-white">
                            {entry.scan.exposure_score}/100
                          </td>
                          <td className="py-3.5">
                            <Link
                              href={`/?address=${encodeURIComponent(entry.address)}`}
                              className="inline-flex items-center gap-1 font-medium text-cyan hover:underline"
                            >
                              Inspect <ArrowRight className="h-4 w-4" />
                            </Link>
                          </td>
                        </>
                      ) : (
                        <td colSpan={5} className="py-3.5 text-warn">
                          {entry.error ?? "Temporarily unavailable"}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      )}
    </div>
  );
}
