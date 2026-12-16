"use client";

import Link from "next/link";
import { useState } from "react";
import { Play, ShieldAlert, ShieldCheck } from "lucide-react";
import { scanBatch, type BatchScanSummary } from "@/lib/api";

const SAMPLE_TREASURY = [
  "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa",
  "bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr",
  "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
].join("\n");

export default function BatchPage() {
  const [raw, setRaw] = useState(SAMPLE_TREASURY);
  const [summary, setSummary] = useState<BatchScanSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    const list = raw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
    if (list.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      setSummary(await scanBatch(list));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Batch scan failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full space-y-6">
      <div className="space-y-1">
        <p className="text-sm font-medium text-brand">Multi-Address Treasury Audit</p>
        <h1 className="text-3xl font-bold text-slate-100">Batch Treasury Quantum Exposure Scanner</h1>
        <p className="text-base text-slate-300">
          Paste up to 20 public Bitcoin or Ethereum addresses (one per line) to calculate how much
          BTC and ETH sits on exposed public keys vs hash-protected addresses or smart contracts.
        </p>
      </div>

      <div className="rounded-2xl border border-line bg-card p-5 space-y-3">
        <textarea
          rows={5}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="One Bitcoin or Ethereum address per line (max 20)..."
          className="w-full rounded-xl border border-line bg-canvas p-3 font-mono text-base text-slate-100 focus:border-brand focus:outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setRaw(SAMPLE_TREASURY)}
            className="text-sm text-cyan hover:underline"
          >
            Load 4-address mainnet sample treasury
          </button>
          <button
            type="button"
            onClick={run}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-5 py-2 text-sm font-semibold text-white hover:bg-[#4f46e5] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" /> {loading ? "Scanning All Addresses..." : "Run Batch Scan"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          {error}
        </div>
      )}

      {summary && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-line bg-card p-4">
              <div className="text-sm text-slate-400">Scanned / Failed</div>
              <div className="mt-1 font-mono text-3xl font-bold text-slate-100">
                {summary.succeeded} / {summary.failed}
              </div>
            </div>
            <div className="rounded-xl border border-danger/30 bg-card p-4">
              <div className="text-sm text-slate-400">Exposed Pubkeys</div>
              <div className="mt-1 font-mono text-3xl font-bold text-danger">
                {summary.exposed_count}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-card p-4">
              <div className="text-sm text-slate-400">BTC on Exposed Keys</div>
              <div className="mt-1 font-mono text-xl font-bold text-danger">
                {summary.btc_exposed} BTC
              </div>
              <div className="text-sm text-safe">Hash-protected: {summary.btc_hash_protected} BTC</div>
            </div>
            <div className="rounded-xl border border-line bg-card p-4">
              <div className="text-sm text-slate-400">ETH on Exposed EOAs</div>
              <div className="mt-1 font-mono text-xl font-bold text-danger">
                {summary.eth_exposed} ETH
              </div>
              <div className="text-sm text-safe">Hash-protected: {summary.eth_hash_protected} ETH</div>
            </div>
            <div className="rounded-xl border border-line bg-card p-4">
              <div className="text-sm text-slate-400">ETH in Contracts</div>
              <div className="mt-1 font-mono text-xl font-bold text-cyan">
                {summary.eth_in_contracts.toLocaleString()} ETH
              </div>
              <div className="text-sm text-slate-500">{summary.contract_count} contract(s)</div>
            </div>
          </div>

          {/* Mobile card list */}
          <div className="space-y-3 md:hidden">
            {summary.items.map((item, idx) => (
              <div
                key={`${item.input_address}-m-${idx}`}
                className="space-y-1.5 rounded-xl border border-line bg-card p-4"
              >
                {item.ok && item.result ? (
                  <>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="uppercase text-slate-400">{item.result.chain}</span>
                      <span className="font-mono font-bold text-white">
                        {item.result.exposure_score}/100
                      </span>
                    </div>
                    <Link
                      href={`/?address=${encodeURIComponent(item.result.address)}`}
                      className="block break-all font-mono text-xs text-cyan hover:underline"
                    >
                      {item.result.address}
                    </Link>
                    <div className="text-xs text-slate-300">{item.result.address_type}</div>
                    <div className="flex items-center justify-between border-t border-line/60 pt-2 text-xs">
                      <span className="font-mono text-slate-200">
                        {item.result.balance_native.toLocaleString()} {item.result.balance_unit}
                      </span>
                      {item.result.pubkey_exposed_on_chain ? (
                        <span className="inline-flex items-center gap-1 font-medium text-danger">
                          <ShieldAlert className="h-3.5 w-3.5" /> Exposed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-safe">
                          <ShieldCheck className="h-3.5 w-3.5" /> Protected / Contract
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="break-all font-mono text-xs text-slate-400">{item.input_address}</div>
                    <div className="text-xs text-danger">{item.error}</div>
                  </>
                )}
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-2xl border border-line bg-card p-5 md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-slate-400">
                <tr>
                  <th className="py-2 pr-4">Chain</th>
                  <th className="py-2 pr-4">Address</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Balance</th>
                  <th className="py-2 pr-4">Pubkey Status</th>
                  <th className="py-2">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {summary.items.map((item, idx) => (
                  <tr key={`${item.input_address}-${idx}`}>
                    {item.ok && item.result ? (
                      <>
                        <td className="py-2.5 pr-4 uppercase text-slate-300">{item.result.chain}</td>
                        <td className="py-2.5 pr-4 font-mono text-cyan">
                          <Link
                            href={`/?address=${encodeURIComponent(item.result.address)}`}
                            className="hover:underline"
                          >
                            {item.result.address}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-4 text-slate-300">{item.result.address_type}</td>
                        <td className="py-2.5 pr-4 font-mono text-slate-100">
                          {item.result.balance_native.toLocaleString()} {item.result.balance_unit}
                        </td>
                        <td className="py-2.5 pr-4">
                          {item.result.pubkey_exposed_on_chain ? (
                            <span className="inline-flex items-center gap-1 text-danger font-medium">
                              <ShieldAlert className="h-3.5 w-3.5" /> Exposed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-safe font-medium">
                              <ShieldCheck className="h-3.5 w-3.5" /> Protected / Contract
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 font-mono font-bold text-slate-100">
                          {item.result.exposure_score}/100
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-2.5 pr-4 text-danger">ERR</td>
                        <td className="py-2.5 pr-4 font-mono text-slate-400">{item.input_address}</td>
                        <td colSpan={4} className="py-2.5 text-danger">
                          {item.error}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
