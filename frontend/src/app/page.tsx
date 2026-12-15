"use client";

import { useEffect, useRef, useState } from "react";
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
  const [scanningTarget, setScanningTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    fetchSamples().then(setSamples).catch(() => {});
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const run = async (addrOverride?: string, chainOverride?: "auto" | "bitcoin" | "ethereum") => {
    const target = (addrOverride ?? address).trim();
    if (!target) return;

    // Cancel any previous in-flight scan so stale responses can never overwrite newer ones
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++requestIdRef.current;

    setLoading(true);
    setScanningTarget(target);
    setError(null);
    setResult(null);
    try {
      const data = await scanAddress(target, chainOverride ?? chain, controller.signal);
      if (reqId !== requestIdRef.current) return;
      setResult(data);
    } catch (e: unknown) {
      if (reqId !== requestIdRef.current) return;
      if (e instanceof Error && e.name === "AbortError") return;
      setResult(null);
      setError(e instanceof Error ? e.message : "Scan failed");
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
        setScanningTarget(null);
      }
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Hero */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-medium text-brand">
          <Radar className="h-3.5 w-3.5" /> Live Mainnet Inspection (Bitcoin & Ethereum)
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
          On-Chain Quantum Exposure Scanner
        </h1>
        <p className="text-sm text-slate-400">
          Paste any public <strong className="text-slate-200">Bitcoin</strong> or{" "}
          <strong className="text-slate-200">Ethereum</strong> address to inspect live on-chain
          history and see whether its raw <code className="font-mono text-cyan">secp256k1</code>{" "}
          public key is already exposed to a future quantum attacker or still hidden behind a hash.
        </p>
      </div>

      {/* Scanner Input Card */}
      <div className="w-full rounded-2xl border border-line bg-card p-5 shadow-xl">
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
            className="rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-slate-200 focus:border-brand focus:outline-none"
          >
            <option value="auto">Auto-detect</option>
            <option value="bitcoin">Bitcoin</option>
            <option value="ethereum">Ethereum</option>
          </select>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setChain("auto");
              }}
              placeholder="Paste public Bitcoin (1..., 3..., bc1q..., bc1p...) or Ethereum (0x...) address"
              className="w-full rounded-xl border border-line bg-canvas py-2.5 pl-10 pr-4 font-mono text-sm text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-brand focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !address.trim()}
            className="rounded-xl border border-brand bg-brand px-5 py-2.5 text-sm font-semibold text-canvas transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? "Scanning Mainnet..." : "Scan Address"}
          </button>
        </form>

        <p className="mt-2.5 text-xs text-slate-500">
          Read-only public check. Never paste seed phrases or private keys (automatically rejected).
        </p>

        {/* Quick 1-click real mainnet samples */}
        {samples.length > 0 && (
          <div className="mt-4 border-t border-line/70 pt-4">
            <div className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-400">
              Try a real mainnet sample address:
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {samples.map((s) => (
                <button
                  key={s.address}
                  type="button"
                  onClick={() => {
                    setAddress(s.address);
                    setChain("auto");
                    run(s.address, "auto");
                  }}
                  className={`rounded-xl border p-3 text-left transition ${
                    (result?.address.toLowerCase() === s.address.toLowerCase() ||
                      scanningTarget?.toLowerCase() === s.address.toLowerCase())
                      ? "border-brand bg-brand/10"
                      : "border-line bg-canvas/70 hover:border-brand/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">{s.label}</span>
                    <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] uppercase text-brand">
                      {s.chain}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-cyan">{s.address}</div>
                  <div className="mt-1 text-[11px] text-slate-500">{s.why_interesting}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {loading && scanningTarget && (
        <div className="flex items-center gap-3 rounded-xl border border-brand/30 bg-card p-5 text-sm text-slate-300">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span>
            Querying live mainnet for{" "}
            <code className="font-mono text-cyan">{scanningTarget}</code>…
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {/* Live Scan Result */}
      {result && (
        <div className="w-full rounded-2xl border border-line bg-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold tracking-wide ${
                    LEVEL_UI[result.exposure_level].badge
                  }`}
                >
                  {LEVEL_UI[result.exposure_level].label}
                </span>
                <span className="rounded-full border border-line px-2.5 py-0.5 text-xs uppercase text-slate-300">
                  {result.chain}
                </span>
                <span className="text-xs text-slate-400">{result.address_type}</span>
              </div>
              <div className="break-all font-mono text-sm text-slate-100">{result.address}</div>
              <p className="text-sm text-slate-300">{result.summary}</p>
            </div>

            <div className="flex flex-col items-end gap-2">
              <div className="text-right">
                <div className="text-xs uppercase text-slate-500">Exposure Score</div>
                <div className="font-mono text-3xl font-bold text-slate-100">
                  {result.exposure_score}
                  <span className="text-sm text-slate-500">/100</span>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => downloadReport("pdf", { scan: result })}
                  className="inline-flex items-center gap-1 rounded-lg border border-brand/40 bg-brand/10 px-3 py-1.5 text-xs font-medium text-brand hover:bg-brand/20"
                >
                  <Download className="h-3.5 w-3.5" /> PDF Report
                </button>
                <button
                  type="button"
                  onClick={() => downloadReport("csv", { scan: result })}
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-brand"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
              </div>
            </div>
          </div>

          {/* Score bar */}
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-canvas">
            <div
              className={`h-full transition-all ${LEVEL_UI[result.exposure_level].bar}`}
              style={{ width: `${result.exposure_score}%` }}
            />
          </div>

          {/* Telemetry row */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-line bg-canvas/70 p-3">
              <div className="text-xs text-slate-500">Public Key On-Chain</div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                {result.pubkey_exposed_on_chain ? (
                  <span className="inline-flex items-center gap-1 text-danger">
                    <ShieldAlert className="h-4 w-4" /> Exposed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-brand">
                    <ShieldCheck className="h-4 w-4" /> Hidden / Not EOA
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/70 p-3">
              <div className="text-xs text-slate-500">Confirmed Balance</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
                {result.balance_native.toLocaleString(undefined, { maximumFractionDigits: 8 })}{" "}
                {result.balance_unit}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/70 p-3">
              <div className="text-xs text-slate-500">
                {result.chain === "bitcoin" ? "Spent Outputs" : "Outgoing Nonce"}
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-cyan">
                {result.outgoing_tx_count.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/70 p-3">
              <div className="text-xs text-slate-500">Live Data Source</div>
              <div className="mt-1 text-xs font-medium text-slate-200">{result.data_source}</div>
            </div>
          </div>

          {/* Evidence & Recommendations */}
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-line/80 bg-canvas/50 p-4">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-cyan">
                On-Chain Technical Evidence
              </h2>
              <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-300">
                {result.technical_evidence.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-line/80 bg-canvas/50 p-4">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand">
                Recommended Hardening Actions
              </h2>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {result.recommendations.map((r) => (
                  <li key={r} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">{result.caveat}</p>
        </div>
      )}
    </div>
  );
}
