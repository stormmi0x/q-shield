"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Download } from "lucide-react";
import { runSimulation, simReportUrl, type SimulationResult } from "@/lib/api";
import { MetricBarChart } from "@/components/charts/bar-chart";

const ALGOS = [
  { id: "falcon-512", label: "Falcon-512 (666 B sig)" },
  { id: "ml-dsa-44", label: "ML-DSA-44 (2,420 B sig)" },
  { id: "ml-dsa-65", label: "ML-DSA-65 (3,309 B sig)" },
  { id: "ml-dsa-87", label: "ML-DSA-87 (4,627 B sig)" },
  { id: "slh-dsa-sha2-128s", label: "SLH-DSA-128s (7,856 B sig)" },
];

export default function SimulatorPage() {
  const [chain, setChain] = useState<"bitcoin" | "ethereum" | "solana">("bitcoin");
  const [algorithm, setAlgorithm] = useState("ml-dsa-44");
  const [hybridMode, setHybridMode] = useState(false);
  const [discount, setDiscount] = useState(0);
  const [ethPrecompile, setEthPrecompile] = useState(true);
  const [sim, setSim] = useState<SimulationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    runSimulation({
      chain,
      algorithm,
      hybrid_mode: hybridMode,
      compression_discount_pct: discount,
      eth_native_precompile: ethPrecompile,
    })
      .then((res) => {
        if (!active) return;
        setSim(res);
        setError(null);
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [chain, algorithm, hybridMode, discount, ethPrecompile]);

  const reportParams = {
    chain,
    algorithm,
    hybrid_mode: hybridMode,
    compression_discount_pct: discount,
    eth_native_precompile: ethPrecompile,
  };

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-brand">Protocol-Aware PQC Modeling</p>
          <h1 className="text-3xl font-bold text-slate-100">
            PQC Block-Size, Gas & Throughput Impact Simulator
          </h1>
          <p className="text-base text-slate-300">
            Compare how Bitcoin SegWit weight units, Ethereum EVM gas & calldata pricing, and
            Solana&apos;s hard 1,232-byte UDP packet MTU react to NIST post-quantum signatures.
          </p>
        </div>

        {loading && !sim && !error && (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-card p-4 text-sm text-slate-200">
          <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span>Running protocol simulation…</span>
        </div>
      )}

      {sim && (
          <div className="flex gap-2">
            <a
              href={simReportUrl("pdf", reportParams)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand/40 bg-brand/10 px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand/20"
            >
              <Download className="h-3.5 w-3.5" /> Server-Verified PDF
            </a>
            <a
              href={simReportUrl("csv", reportParams)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-sm font-medium text-slate-300 hover:border-brand"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="grid gap-4 rounded-2xl border border-line bg-card p-5 md:grid-cols-3">
        <div className="space-y-2">
          <label className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            1. Blockchain Network
          </label>
          <div className="flex gap-2">
            {(["bitcoin", "ethereum", "solana"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setChain(c)}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium capitalize transition ${
                  chain === c
                    ? "border-brand bg-brand/15 text-brand"
                    : "border-line bg-canvas text-slate-400 hover:text-slate-200"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            2. Post-Quantum Signature Scheme
          </label>
          <select
            aria-label="Post-quantum algorithm"
            value={algorithm}
            onChange={(e) => setAlgorithm(e.target.value)}
            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-base text-slate-100 focus:border-brand focus:outline-none"
          >
            {ALGOS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2.5">
          <label className="flex items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={hybridMode}
              onChange={(e) => setHybridMode(e.target.checked)}
            />
            Hybrid Mode (ship Classical + PQ signatures)
          </label>
          {chain === "ethereum" && (
            <label className="flex items-center gap-2 text-sm text-cyan">
              <input
                type="checkbox"
                checked={ethPrecompile}
                onChange={(e) => setEthPrecompile(e.target.checked)}
              />
              Native EVM Precompile (uncheck for pure Solidity verifier gas)
            </label>
          )}
          <div>
            <div className="flex justify-between text-sm text-slate-400">
              <span>Aggregation / STARK Compression</span>
              <span className="font-mono text-brand">{discount}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={75}
              step={5}
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value))}
              className="mt-1 w-full accent-brand"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn">
          {error}
        </div>
      )}

      {loading && !sim && !error && (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-card p-4 text-sm text-slate-200">
          <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span>Running protocol simulation…</span>
        </div>
      )}

      {sim && (
        <>
          {sim.protocol_warnings.length > 0 && (
            <div
              className={`space-y-1.5 rounded-xl border p-4 text-sm ${
                sim.exceeds_packet_mtu
                  ? "border-danger/50 bg-danger/10 text-danger"
                  : "border-warn/40 bg-warn/10 text-warn"
              }`}
            >
              {sim.protocol_warnings.map((w) => (
                <div key={w} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-line bg-card p-4">
              <div className="text-sm text-slate-400">Tx Size Overhead</div>
              <div className="mt-1 font-mono text-3xl font-bold text-danger">
                {sim.tx_size_multiplier}x
              </div>
              <div className="mt-1 font-mono text-sm text-slate-500">
                {sim.baseline_tx_bytes} B → {sim.projected_tx_bytes.toLocaleString()} B
              </div>
            </div>
            <div className="rounded-xl border border-line bg-card p-4">
              <div className="text-sm text-slate-400">Effective TPS (Protocol Limit)</div>
              <div className="mt-1 font-mono text-3xl font-bold text-warn">
                {sim.projected_effective_tps}
              </div>
              <div className="mt-1 text-sm text-slate-500">
                Down from {sim.baseline_tps} TPS ({sim.tps_retention_pct}% retained)
              </div>
            </div>
            <div className="rounded-xl border border-line bg-card p-4">
              <div className="text-sm text-slate-400">Projected Raw Block Size</div>
              <div className="mt-1 font-mono text-3xl font-bold text-cyan">
                {sim.projected_block_size_mb} MB
              </div>
              <div className="mt-1 text-sm text-slate-500">
                Baseline: {sim.baseline_block_size_mb} MB
              </div>
            </div>
            <div className="rounded-xl border border-line bg-card p-4">
              <div className="text-sm text-slate-400">Daily Chain Growth</div>
              <div className="mt-1 font-mono text-3xl font-bold text-violet">
                {sim.daily_growth_projected_gb} GB/day
              </div>
              <div className="mt-1 text-sm text-slate-500">
                Baseline: {sim.daily_growth_baseline_gb} GB/day
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-card p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-200">
                Tx Size Multiplier Across NIST PQC Schemes ({sim.chain_name})
              </h2>
              <MetricBarChart
                data={sim.all_algorithms.map((a) => ({
                  name: a.name,
                  value: a.tx_size_multiplier,
                }))}
                unit="x baseline"
                highlightName={sim.algorithm_name}
                defaultColor="#f43f5e"
                highlightColor="#6366f1"
              />
            </div>
            <div className="rounded-xl border border-line bg-card p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-200">
                Projected Effective TPS Under Real Protocol Limits ({sim.chain_name})
              </h2>
              <MetricBarChart
                data={sim.all_algorithms.map((a) => ({
                  name: a.name,
                  value: a.effective_tps,
                }))}
                unit="TPS"
                highlightName={sim.algorithm_name}
                defaultColor="#22d3ee"
                highlightColor="#6366f1"
              />
            </div>
          </div>

          <div className="rounded-xl border border-line bg-card/70 p-4 text-sm text-slate-400">
            <strong className="text-slate-200">Active model:</strong> {sim.protocol_model}.{" "}
            {sim.note}
          </div>
        </>
      )}
    </div>
  );
}
