"use client";

import { useEffect, useState } from "react";
import { Cpu, Download } from "lucide-react";
import { downloadReport, runSimulation, type SimulationResult } from "@/lib/api";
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
  const [sim, setSim] = useState<SimulationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    runSimulation({
      chain,
      algorithm,
      hybrid_mode: hybridMode,
      compression_discount_pct: discount,
    })
      .then((res) => {
        setSim(res);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [chain, algorithm, hybridMode, discount]);

  return (
    <div className="w-full space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan/30 bg-cyan/10 px-4 py-1.5 text-sm font-medium text-cyan">
            <Cpu className="h-4 w-4" /> Exact NIST FIPS 204/205 Size Modeling
          </div>
          <h1 className="text-3xl font-bold text-slate-100 sm:text-4xl">
            PQC Block-Size & Throughput Impact Simulator
          </h1>
          <p className="text-base leading-relaxed text-slate-300 sm:text-lg">
            Model what happens to transaction sizes, block weight, effective TPS, and daily node
            storage if Bitcoin, Ethereum, or Solana switches from 64-byte classical signatures to
            post-quantum schemes.
          </p>
        </div>

        {sim && (
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => downloadReport("pdf", { simulation: sim })}
              className="inline-flex items-center gap-2 rounded-xl border border-brand/50 bg-brand/15 px-4 py-2.5 text-sm font-semibold text-brand hover:bg-brand/25"
            >
              <Download className="h-4 w-4" /> Export PDF
            </button>
            <button
              type="button"
              onClick={() => downloadReport("csv", { simulation: sim })}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-card px-4 py-2.5 text-sm font-semibold text-slate-200 hover:border-brand"
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="grid gap-6 rounded-2xl border border-line bg-card p-6 md:grid-cols-3">
        <div className="space-y-3">
          <label className="block text-sm font-semibold uppercase tracking-wider text-slate-300">
            1. Blockchain Network
          </label>
          <div className="flex gap-2.5">
            {(["bitcoin", "ethereum", "solana"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setChain(c)}
                className={`flex-1 rounded-xl border px-4 py-3 text-sm font-semibold capitalize transition ${
                  chain === c
                    ? "border-brand bg-brand/15 text-brand"
                    : "border-line bg-canvas text-slate-300 hover:text-white"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <label className="block text-sm font-semibold uppercase tracking-wider text-slate-300">
            2. Post-Quantum Signature Scheme
          </label>
          <select
            aria-label="Post-quantum algorithm"
            value={algorithm}
            onChange={(e) => setAlgorithm(e.target.value)}
            className="w-full rounded-xl border border-line bg-canvas px-4 py-3 text-base text-slate-100 focus:border-brand focus:outline-none"
          >
            {ALGOS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-4">
          <label className="flex items-center gap-2.5 text-sm font-medium text-slate-200">
            <input
              type="checkbox"
              checked={hybridMode}
              onChange={(e) => setHybridMode(e.target.checked)}
              className="h-4 w-4"
            />
            Hybrid Mode (ship Classical + PQ signatures together)
          </label>
          <div>
            <div className="flex justify-between text-sm text-slate-300">
              <span>Aggregation / Witness Compression</span>
              <span className="font-mono font-semibold text-brand">{discount}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={75}
              step={5}
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value))}
              className="mt-2 w-full accent-emerald-500"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-warn/40 bg-warn/10 p-4 text-base text-warn">
          {error}
        </div>
      )}

      {sim && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-line bg-card p-5">
              <div className="text-sm text-slate-400">Tx Size Overhead</div>
              <div className="mt-2 font-mono text-3xl font-bold text-danger">
                {sim.tx_size_multiplier}x
              </div>
              <div className="mt-1.5 font-mono text-sm text-slate-400">
                {sim.baseline_tx_bytes} B → {sim.projected_tx_bytes.toLocaleString()} B
              </div>
            </div>
            <div className="rounded-xl border border-line bg-card p-5">
              <div className="text-sm text-slate-400">Effective TPS (Fixed Block Limit)</div>
              <div className="mt-2 font-mono text-3xl font-bold text-warn">
                {sim.projected_effective_tps}
              </div>
              <div className="mt-1.5 text-sm text-slate-400">
                Down from {sim.baseline_tps} TPS ({sim.tps_retention_pct}% retained)
              </div>
            </div>
            <div className="rounded-xl border border-line bg-card p-5">
              <div className="text-sm text-slate-400">Projected Block Size (Same Tx Count)</div>
              <div className="mt-2 font-mono text-3xl font-bold text-cyan">
                {sim.projected_block_size_mb} MB
              </div>
              <div className="mt-1.5 text-sm text-slate-400">
                Baseline: {sim.baseline_block_size_mb} MB
              </div>
            </div>
            <div className="rounded-xl border border-line bg-card p-5">
              <div className="text-sm text-slate-400">Daily Chain Growth (Same Tx Count)</div>
              <div className="mt-2 font-mono text-3xl font-bold text-violet">
                {sim.daily_growth_projected_gb} GB/day
              </div>
              <div className="mt-1.5 text-sm text-slate-400">
                Baseline: {sim.daily_growth_baseline_gb} GB/day
              </div>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-line bg-card p-6">
              <h2 className="mb-4 text-base font-semibold text-slate-100">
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
                highlightColor="#10b981"
              />
            </div>
            <div className="rounded-2xl border border-line bg-card p-6">
              <h2 className="mb-4 text-base font-semibold text-slate-100">
                Projected Effective TPS Under Fixed Block Budget ({sim.chain_name})
              </h2>
              <MetricBarChart
                data={sim.all_algorithms.map((a) => ({
                  name: a.name,
                  value: a.effective_tps,
                }))}
                unit="TPS"
                highlightName={sim.algorithm_name}
                defaultColor="#22d3ee"
                highlightColor="#10b981"
              />
            </div>
          </div>

          <div className="rounded-xl border border-line bg-card/80 p-5 text-sm leading-relaxed text-slate-300">
            {sim.note}
          </div>
        </>
      )}
    </div>
  );
}
