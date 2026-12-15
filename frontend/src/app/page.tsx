"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Radar,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  downloadReport,
  fetchSamples,
  scanAddress,
  type AddressScanResult,
  type ExposureLevel,
  type SampleAddress,
} from "@/lib/api";

const LEVEL_UI: Record<ExposureLevel, { label: string; badge: string; bar: string }> = {
  high_pubkey_exposed: {
    label: "PUBLIC KEY EXPOSED ON-CHAIN",
    badge: "border-danger/40 bg-danger/15 text-danger",
    bar: "bg-danger",
  },
  hash_protected: {
    label: "HASH-PROTECTED UNTIL SPEND",
    badge: "border-brand/40 bg-brand/15 text-brand",
    bar: "bg-brand",
  },
  smart_contract_dependent: {
    label: "SMART CONTRACT (VERIFY LOGIC)",
    badge: "border-cyan/40 bg-cyan/15 text-cyan",
    bar: "bg-cyan",
  },
  empty_reused: {
    label: "EMPTY — PRIOR PUBKEY EXPOSED",
    badge: "border-warn/40 bg-warn/15 text-warn",
    bar: "bg-warn",
  },
  empty_unused: {
    label: "UNUSED / NO EXPOSURE",
    badge: "border-slate-600 bg-white/5 text-slate-300",
    bar: "bg-slate-400",
  },
};

export default function ScannerPage() {
  const [address, setAddress] = useState("");
  const [chain, setChain] = useState<"auto" | "bitcoin" | "ethereum">("auto");
  const [samples, setSamples] = useState<SampleAddress[]>([]);
  const [result, setResult] = useState<AddressScanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchSamples().then(setSamples).catch(() => {});
  }, []);

  const run = async (addrOverride?: string, chainOverride?: "auto" | "bitcoin" | "ethereum") => {
    const target = (addrOverride ?? address).trim();
    if (!target) return;
    setLoading(true);
    setError(null);
    try {
      const data = await scanAddress(target, chainOverride ?? chain);
      setResult(data);
    } catch (e: unknown) {
      setResult(null);
      setError(e instanceof Error ? e.message : "Scan failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full space-y-7">
      {/* Hero */}
      <div className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-4 py-1.5 text-sm font-medium text-brand">
          <Radar className="h-4 w-4" /> Live Mainnet Inspection (Bitcoin & Ethereum)
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-100 sm:text-4xl">
          On-Chain Quantum Exposure Scanner
        </h1>
        <p className="text-base leading-relaxed text-slate-300 sm:text-lg">
          Paste any public <strong className="text-white">Bitcoin</strong> or{" "}
          <strong className="text-white">Ethereum</strong> address to inspect live on-chain history
          and see whether its raw <code className="font-mono text-cyan">secp256k1</code> public key
          is already exposed to a future quantum attacker or still hidden behind a hash.
        </p>
      </div>

      {/* Scanner Input Card */}
      <div className="w-full rounded-2xl border border-line bg-card p-6 shadow-xl sm:p-7">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <select
            aria-label="Blockchain"
            value={chain}
            onChange={(e) => setChain(e.target.value as "auto" | "bitcoin" | "ethereum")}
            className="rounded-xl border border-line bg-canvas px-4 py-3.5 text-base text-slate-100 focus:border-brand focus:outline-none"
          >
            <option value="auto">Auto-detect</option>
            <option value="bitcoin">Bitcoin</option>
            <option value="ethereum">Ethereum</option>
          </select>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-4 h-5 w-5 text-slate-400" />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Paste public Bitcoin (1..., 3..., bc1q..., bc1p...) or Ethereum (0x...) address"
              className="w-full rounded-xl border border-line bg-canvas py-3.5 pl-12 pr-4 font-mono text-base text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-brand focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !address.trim()}
            className="rounded-xl border border-brand bg-brand px-7 py-3.5 text-base font-semibold text-canvas transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? "Scanning Mainnet..." : "Scan Address"}
          </button>
        </form>

        <p className="mt-3 text-sm text-slate-400">
          Read-only public check. Never paste seed phrases or private keys (automatically rejected).
        </p>

        {/* Quick 1-click real mainnet samples */}
        {samples.length > 0 && (
          <div className="mt-6 border-t border-line/70 pt-5">
            <div className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
              Try a real mainnet sample address:
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {samples.map((s) => (
                <button
                  key={s.address}
                  type="button"
                  onClick={() => {
                    setAddress(s.address);
                    setChain(s.chain);
                    run(s.address, s.chain);
                  }}
                  className="rounded-xl border border-line bg-canvas/80 p-4 text-left transition hover:border-brand/60 hover:bg-canvas"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-100">{s.label}</span>
                    <span className="rounded-md bg-brand/10 px-2 py-0.5 font-mono text-xs font-semibold uppercase text-brand">
                      {s.chain}
                    </span>
                  </div>
                  <div className="mt-2 truncate font-mono text-sm text-cyan">{s.address}</div>
                  <div className="mt-2 text-sm leading-snug text-slate-400">{s.why_interesting}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-danger/40 bg-danger/10 p-5 text-base text-danger">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {/* Live Scan Result */}
      {result && (
        <div className="w-full rounded-2xl border border-line bg-card p-6 shadow-xl sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`rounded-full border px-4 py-1.5 text-sm font-bold tracking-wide ${
                    LEVEL_UI[result.exposure_level].badge
                  }`}
                >
                  {LEVEL_UI[result.exposure_level].label}
                </span>
                <span className="rounded-full border border-line px-3 py-1 text-sm font-medium uppercase text-slate-200">
                  {result.chain}
                </span>
                <span className="text-base text-slate-300">{result.address_type}</span>
              </div>
              <div className="break-all font-mono text-lg font-medium text-white">
                {result.address}
              </div>
              <p className="text-base leading-relaxed text-slate-200">{result.summary}</p>
            </div>

            <div className="flex flex-col items-end gap-3">
              <div className="text-right">
                <div className="text-sm font-medium uppercase tracking-wider text-slate-400">
                  Exposure Score
                </div>
                <div className="font-mono text-4xl font-bold text-white sm:text-5xl">
                  {result.exposure_score}
                  <span className="text-lg text-slate-400">/100</span>
                </div>
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => downloadReport("pdf", { scan: result })}
                  className="inline-flex items-center gap-2 rounded-xl border border-brand/50 bg-brand/15 px-4 py-2 text-sm font-semibold text-brand hover:bg-brand/25"
                >
                  <Download className="h-4 w-4" /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => downloadReport("csv", { scan: result })}
                  className="inline-flex items-center gap-2 rounded-xl border border-line bg-canvas px-4 py-2 text-sm font-semibold text-slate-200 hover:border-brand"
                >
                  <Download className="h-4 w-4" /> CSV
                </button>
              </div>
            </div>
          </div>

          {/* Score bar */}
          <div className="mt-6 h-3 w-full overflow-hidden rounded-full bg-canvas">
            <div
              className={`h-full transition-all ${LEVEL_UI[result.exposure_level].bar}`}
              style={{ width: `${result.exposure_score}%` }}
            />
          </div>

          {/* Telemetry row */}
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-line bg-canvas/80 p-4">
              <div className="text-sm text-slate-400">Public Key On-Chain</div>
              <div className="mt-2 flex items-center gap-2 text-lg font-semibold">
                {result.pubkey_exposed_on_chain ? (
                  <span className="inline-flex items-center gap-1.5 text-danger">
                    <ShieldAlert className="h-5 w-5" /> Exposed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-brand">
                    <ShieldCheck className="h-5 w-5" /> Hidden / Not EOA
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/80 p-4">
              <div className="text-sm text-slate-400">Confirmed Balance</div>
              <div className="mt-2 font-mono text-lg font-semibold text-white">
                {result.balance_native.toLocaleString(undefined, { maximumFractionDigits: 8 })}{" "}
                {result.balance_unit}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/80 p-4">
              <div className="text-sm text-slate-400">
                {result.chain === "bitcoin" ? "Spent Outputs" : "Outgoing Nonce"}
              </div>
              <div className="mt-2 font-mono text-lg font-semibold text-cyan">
                {result.outgoing_tx_count.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/80 p-4">
              <div className="text-sm text-slate-400">Live Data Source</div>
              <div className="mt-2 text-sm font-medium text-slate-100">{result.data_source}</div>
            </div>
          </div>

          {/* Evidence & Recommendations */}
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-canvas/60 p-5">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-cyan">
                On-Chain Technical Evidence
              </h2>
              <ul className="list-disc space-y-2 pl-5 text-base text-slate-200">
                {result.technical_evidence.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-line bg-canvas/60 p-5">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-brand">
                Recommended Hardening Actions
              </h2>
              <ul className="space-y-2.5 text-base text-slate-200">
                {result.recommendations.map((r) => (
                  <li key={r} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-brand" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-slate-400">{result.caveat}</p>
        </div>
      )}
    </div>
  );
}
