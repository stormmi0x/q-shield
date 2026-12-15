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
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-4 py-1 text-sm font-medium text-brand">
            <Trophy className="h-4 w-4" /> Live Mainnet Watchlist (5-Minute Cache)
          </div>
          <h1 className="text-3xl font-bold text-white">
            Public Treasuries &amp; Famous Wallets Quantum Exposure Index
          </h1>
          <p className="text-base text-slate-300">
            Live read-only audit of well-known Bitcoin and Ethereum mainnet addresses, foundation
            treasuries, and core smart contracts. Click any row to inspect its full cryptographic breakdown.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-line bg-card px-4 py-2 text-sm font-medium text-slate-200 hover:border-brand disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh Live Data
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-base text-danger">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center gap-3 rounded-2xl border border-brand/30 bg-card p-6 text-base text-slate-200">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span>Scanning live Bitcoin &amp; Ethereum mainnet addresses…</span>
        </div>
      ) : (
        data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-line bg-card p-5">
                <div className="text-sm text-slate-400">Tracked Public Addresses</div>
                <div className="mt-1 font-mono text-3xl font-bold text-white">
                  {data.total_entries}
                </div>
              </div>
              <div className="rounded-xl border border-danger/30 bg-card p-5">
                <div className="text-sm text-slate-400">Exposed Public Keys</div>
                <div className="mt-1 font-mono text-3xl font-bold text-danger">
                  {data.exposed_count}
                </div>
              </div>
              <div className="rounded-xl border border-brand/30 bg-card p-5">
                <div className="text-sm text-slate-400">Hash-Protected</div>
                <div className="mt-1 font-mono text-3xl font-bold text-brand">
                  {data.hash_protected_count}
                </div>
              </div>
              <div className="rounded-xl border border-cyan/30 bg-card p-5">
                <div className="text-sm text-slate-400">Smart Contracts Audited</div>
                <div className="mt-1 font-mono text-3xl font-bold text-cyan">
                  {data.contract_count}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-card p-5 overflow-x-auto">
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
                      <td className="py-3.5 pr-4 uppercase font-mono text-xs text-slate-300">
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
