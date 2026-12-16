"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Download,
  HelpCircle,
  Link2,
  Lock,
  Radar,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  fetchSamples,
  scanAddress,
  scanReportUrl,
  type AddressScanResult,
  type ExposureLevel,
  type SampleAddress,
} from "@/lib/api";

const LEVEL_UI: Record<
  ExposureLevel,
  { label: string; plainVerdict: string; badge: string; bar: string }
> = {
  high_pubkey_exposed: {
    label: "PUBLIC KEY EXPOSED ON-CHAIN",
    plainVerdict:
      "Your wallet's raw public key is already visible on the public blockchain. Today's quantum computers cannot break it yet, but when large quantum computers arrive in the future, exposed keys are the primary target.",
    badge: "border-danger/40 bg-danger/15 text-danger",
    bar: "bg-danger",
  },
  hash_protected: {
    label: "HASH-PROTECTED UNTIL SPEND",
    plainVerdict:
      "Good news for long-term storage: your raw public key has NOT been revealed on-chain yet — only a cryptographic hash is visible. Keep it receive-only until you're ready to move funds.",
    badge: "border-brand/40 bg-brand/15 text-brand",
    bar: "bg-brand",
  },
  smart_contract_dependent: {
    label: "SMART CONTRACT AUDIT",
    plainVerdict:
      "This address is a smart contract, not a normal single-key wallet. Its quantum safety depends on the contract's code (like ecrecover) and who controls its admin or multisig signer keys.",
    badge: "border-cyan/40 bg-cyan/15 text-cyan",
    bar: "bg-cyan",
  },
  empty_reused: {
    label: "EMPTY — OLD KEY EXPOSED",
    plainVerdict:
      "This address currently holds 0 native balance, so nothing is immediately at risk here — but its public key was revealed earlier. Avoid sending new funds back to it.",
    badge: "border-warn/40 bg-warn/15 text-warn",
    bar: "bg-warn",
  },
  empty_unused: {
    label: "FRESH & UNUSED ADDRESS",
    plainVerdict:
      "This address has no transaction history yet and no exposed public key. Follow best practice by never reusing an address after you spend from it.",
    badge: "border-slate-500 bg-white/5 text-slate-200",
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
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    fetchSamples().then(setSamples).catch(() => {});
    const urlAddr = new URLSearchParams(window.location.search).get("address");
    if (urlAddr && urlAddr.trim()) {
      setAddress(urlAddr.trim());
      run(urlAddr.trim(), "auto");
    }
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (addrOverride?: string, chainOverride?: "auto" | "bitcoin" | "ethereum") => {
    const target = (addrOverride ?? address).trim();
    if (!target) return;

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
      const nextUrl = `${window.location.pathname}?address=${encodeURIComponent(data.address)}`;
      window.history.replaceState(null, "", nextUrl);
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
    <div className="w-full space-y-5 sm:space-y-6">
      {/* Clean Mobile-First Hero */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-medium text-brand sm:px-4 sm:py-1.5 sm:text-sm">
          <Radar className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <span className="sm:hidden">Live BTC &amp; ETH Scanner · Read-Only</span>
          <span className="hidden sm:inline">
            Live Mainnet Inspection · Bitcoin &amp; Ethereum · 100% Read-Only
          </span>
        </div>
        <h1 className="text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
          Check If Any Crypto Wallet Is Exposed to Quantum Attacks
        </h1>
        <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
          Paste any public <strong className="text-white">Bitcoin</strong> or{" "}
          <strong className="text-white">Ethereum</strong> address to check in plain English whether
          its public key is visible on-chain or safely hidden behind a hash.
        </p>
      </div>

      {/* Scanner Input Card */}
      <div className="w-full rounded-2xl border border-line bg-card p-4 shadow-xl sm:p-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
          className="flex flex-col gap-2.5 sm:flex-row sm:gap-3"
        >
          <select
            aria-label="Blockchain"
            value={chain}
            onChange={(e) => setChain(e.target.value as "auto" | "bitcoin" | "ethereum")}
            className="h-12 rounded-xl border border-line bg-canvas px-3.5 text-base text-slate-100 focus:border-brand focus:outline-none sm:w-40"
          >
            <option value="auto">Auto-detect</option>
            <option value="bitcoin">Bitcoin</option>
            <option value="ethereum">Ethereum</option>
          </select>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
            <input
              type="text"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setChain("auto");
              }}
              placeholder="Paste Bitcoin (1..., bc1...) or Ethereum (0x...) address"
              className="h-12 w-full rounded-xl border border-line bg-canvas pl-11 pr-3.5 font-mono text-base text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-brand focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !address.trim()}
            className="h-12 w-full rounded-xl border border-brand bg-brand px-6 text-base font-semibold text-canvas transition hover:bg-emerald-400 disabled:opacity-50 sm:w-auto"
          >
            {loading ? "Scanning..." : "Scan Address"}
          </button>
        </form>

        <div className="mt-2.5 flex items-center gap-1.5 text-xs text-brand sm:text-sm">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>Public addresses only — private keys &amp; seed phrases are blocked.</span>
        </div>

        {/* Sample Addresses */}
        {samples.length > 0 && (
          <div className="mt-4 border-t border-line/70 pt-4 sm:mt-5 sm:pt-5">
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300 sm:text-sm">
              <Sparkles className="h-4 w-4 text-brand" /> Try a live example:
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3.5 xl:grid-cols-4">
              {samples.map((s) => (
                <button
                  key={s.address}
                  type="button"
                  onClick={() => {
                    setAddress(s.address);
                    setChain("auto");
                    run(s.address, "auto");
                  }}
                  className={`rounded-xl border p-3.5 text-left transition sm:p-4 ${
                    result?.address.toLowerCase() === s.address.toLowerCase() ||
                    scanningTarget?.toLowerCase() === s.address.toLowerCase()
                      ? "border-brand bg-brand/10"
                      : "border-line bg-canvas/75 hover:border-brand/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{s.label}</span>
                    <span className="shrink-0 rounded-md bg-brand/15 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-brand">
                      {s.chain}
                    </span>
                  </div>
                  <div className="mt-1.5 truncate font-mono text-xs text-cyan sm:text-sm">
                    {s.address}
                  </div>
                  <div className="mt-1 hidden text-sm leading-snug text-slate-400 sm:block">
                    {s.why_interesting}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Loading */}
      {loading && scanningTarget && (
        <div className="flex items-center gap-3 rounded-2xl border border-brand/40 bg-card p-4 text-sm text-slate-100 sm:p-5 sm:text-base">
          <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span className="min-w-0 truncate">
            Scanning <code className="font-mono text-cyan">{scanningTarget}</code>…
          </span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger sm:p-5 sm:text-base">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {/* Live Scan Result */}
      {result && (
        <div className="w-full space-y-4 rounded-2xl border border-line bg-card p-4 shadow-xl sm:space-y-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold tracking-wide sm:text-sm ${
                    LEVEL_UI[result.exposure_level].badge
                  }`}
                >
                  {LEVEL_UI[result.exposure_level].label}
                </span>
                <span className="rounded-full border border-line px-2.5 py-0.5 text-xs uppercase text-slate-200 sm:text-sm">
                  {result.chain}
                </span>
                <span className="text-xs font-medium text-slate-300 sm:text-sm">
                  {result.address_type}
                </span>
              </div>
              <div className="break-all font-mono text-xs font-medium text-white sm:text-base">
                {result.address}
              </div>
            </div>

            <div className="flex flex-col items-start gap-2.5 sm:items-end">
              <div className="flex items-baseline gap-2 sm:block sm:text-right">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Exposure Score
                </span>
                <div className="font-mono text-2xl font-bold text-white sm:text-3xl">
                  {result.exposure_score}
                  <span className="text-sm text-slate-400 sm:text-base">/100</span>
                </div>
              </div>
              <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = `${window.location.origin}/?address=${encodeURIComponent(result.address)}`;
                    navigator.clipboard?.writeText(shareUrl);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-cyan/40 bg-cyan/10 px-3 py-2 text-xs font-medium text-cyan hover:bg-cyan/20 sm:flex-initial sm:text-sm"
                >
                  <Link2 className="h-4 w-4" /> {copiedLink ? "Copied!" : "Share"}
                </button>
                <a
                  href={scanReportUrl("pdf", result.address, result.chain)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-xs font-medium text-brand hover:bg-brand/20 sm:flex-initial sm:text-sm"
                >
                  <Download className="h-4 w-4" /> PDF
                </a>
                <a
                  href={scanReportUrl("csv", result.address, result.chain)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-canvas px-3 py-2 text-xs font-medium text-slate-200 hover:border-brand sm:text-sm"
                >
                  <Download className="h-4 w-4" /> CSV
                </a>
              </div>
            </div>
          </div>

          {/* Plain-English Verdict */}
          <div className="space-y-1.5 rounded-xl border border-line bg-canvas/80 p-3.5 sm:p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-brand">
              What This Means In Plain English
            </div>
            <p className="text-sm leading-relaxed text-slate-100 sm:text-[15px]">
              {LEVEL_UI[result.exposure_level].plainVerdict}
            </p>
            <p className="text-xs text-slate-400 sm:text-sm">{result.summary}</p>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-canvas">
            <div
              className={`h-full transition-all ${LEVEL_UI[result.exposure_level].bar}`}
              style={{ width: `${result.exposure_score}%` }}
            />
          </div>

          {/* Telemetry */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-line bg-canvas/75 p-3 sm:p-4">
              <div className="text-xs text-slate-400 sm:text-sm">Public Key</div>
              <div className="mt-1 flex items-center gap-1 text-sm font-semibold sm:text-base">
                {result.pubkey_exposed_on_chain ? (
                  <span className="inline-flex items-center gap-1 text-danger">
                    <ShieldAlert className="h-4 w-4 shrink-0" /> Exposed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-brand">
                    <ShieldCheck className="h-4 w-4 shrink-0" /> Hidden
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/75 p-3 sm:p-4">
              <div className="text-xs text-slate-400 sm:text-sm">Balance</div>
              <div className="mt-1 truncate font-mono text-sm font-semibold text-white sm:text-base">
                {result.balance_native.toLocaleString(undefined, { maximumFractionDigits: 6 })}{" "}
                {result.balance_unit}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/75 p-3 sm:p-4">
              <div className="text-xs text-slate-400 sm:text-sm">
                {result.chain === "bitcoin" ? "Spent Outputs" : "Outgoing Txs"}
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-cyan sm:text-base">
                {result.outgoing_tx_count.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/75 p-3 sm:p-4">
              <div className="text-xs text-slate-400 sm:text-sm">Source</div>
              <div className="mt-1 truncate text-xs font-medium text-slate-100 sm:text-sm">
                {result.data_source}
              </div>
            </div>
          </div>

          {/* EVM Bytecode Audit Panel */}
          {result.contract_audit && (
            <div className="space-y-3 rounded-xl border border-cyan/30 bg-cyan/5 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan sm:text-sm">
                  <Code2 className="h-4 w-4" /> Smart Contract Code Audit
                </div>
                <span className="font-mono text-xs text-slate-300 sm:text-sm">
                  {result.contract_audit.bytecode_bytes.toLocaleString()} bytes
                </span>
              </div>

              {result.contract_audit.eip7702_delegate_target && (
                <div className="break-all text-xs text-slate-200 sm:text-sm">
                  <strong className="text-white">EIP-7702 Delegate:</strong>{" "}
                  <code className="font-mono text-cyan">
                    {result.contract_audit.eip7702_delegate_target}
                  </code>
                </div>
              )}
              {result.contract_audit.eip1967_implementation && (
                <div className="break-all text-xs text-slate-200 sm:text-sm">
                  <strong className="text-white">EIP-1967 Proxy Impl:</strong>{" "}
                  <code className="font-mono text-cyan">
                    {result.contract_audit.eip1967_implementation}
                  </code>
                </div>
              )}

              <div>
                <div className="mb-1.5 text-xs font-medium text-slate-200 sm:text-sm">
                  Classical Precompiles in Bytecode:
                </div>
                {result.contract_audit.classical_precompiles.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {result.contract_audit.classical_precompiles.map((p) => (
                      <div
                        key={p.address_hex}
                        className="rounded-lg border border-warn/40 bg-canvas/80 p-3 text-xs sm:text-sm"
                      >
                        <div className="font-mono font-semibold text-warn">{p.name}</div>
                        <div className="mt-0.5 text-xs text-slate-300">{p.quantum_note}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-brand sm:text-sm">
                    No direct ecrecover (0x01), BN254, KZG, or BLS12-381 calls found.
                  </div>
                )}
              </div>

              {result.contract_audit.safe_owners.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-medium text-slate-200 sm:text-sm">
                    Gnosis Safe Signer Wallets ({result.contract_audit.safe_owners.length}):
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {result.contract_audit.safe_owners.map((o) => (
                      <div
                        key={o.address}
                        className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas/80 px-3 py-2 text-xs sm:text-sm"
                      >
                        <span className="truncate font-mono text-slate-200">{o.address}</span>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 font-mono text-[11px] ${
                            o.pubkey_exposed
                              ? "bg-danger/15 text-danger"
                              : "bg-brand/15 text-brand"
                          }`}
                        >
                          {o.pubkey_exposed ? `Exposed (${o.nonce})` : "Nonce 0"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Evidence & Recommendations */}
          <div className="grid gap-3.5 lg:grid-cols-2">
            <div className="rounded-xl border border-line/80 bg-canvas/60 p-4 sm:p-5">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-cyan sm:text-sm">
                On-Chain Technical Evidence
              </h2>
              <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-200 sm:text-sm">
                {result.technical_evidence.map((e) => (
                  <li key={e} className="break-words">
                    {e}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-line/80 bg-canvas/60 p-4 sm:p-5">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand sm:text-sm">
                What You Can Do Next
              </h2>
              <ul className="space-y-1.5 text-xs text-slate-200 sm:text-sm">
                {result.recommendations.map((r) => (
                  <li key={r} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="text-xs text-slate-400 sm:text-sm">{result.caveat}</p>
        </div>
      )}

      {/* Easy-to-Understand Visual Guide */}
      <div className="grid gap-3.5 lg:grid-cols-3">
        <div className="space-y-1.5 rounded-2xl border border-brand/30 bg-card/90 p-4 sm:p-5">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-brand">
            <ShieldCheck className="h-5 w-5 shrink-0" /> Hash-Protected (Safer Today)
          </div>
          <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
            A fresh Bitcoin (<code className="font-mono text-cyan">bc1q...</code>) or receive-only
            Ethereum address that has <strong>never spent</strong> only exposes a hash of its key.
          </p>
        </div>

        <div className="space-y-1.5 rounded-2xl border border-danger/30 bg-card/90 p-4 sm:p-5">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-danger">
            <ShieldAlert className="h-5 w-5 shrink-0" /> Public Key Exposed
          </div>
          <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
            Reusing Bitcoin addresses, Taproot (<code className="font-mono text-cyan">bc1p...</code>
            ), historical P2PK, or sending 1 Ethereum tx reveals your raw{" "}
            <code className="font-mono text-cyan">secp256k1</code> key on-chain.
          </p>
        </div>

        <div className="space-y-1.5 rounded-2xl border border-cyan/30 bg-card/90 p-4 sm:p-5">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-cyan">
            <HelpCircle className="h-5 w-5 shrink-0" /> Smart Contracts &amp; Safes
          </div>
          <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
            We inspect live EVM bytecode for <code className="font-mono text-cyan">ecrecover</code>,{" "}
            <code className="font-mono text-cyan">BN254</code>, and{" "}
            <code className="font-mono text-cyan">KZG</code>, plus EIP-7702 &amp; Gnosis Safe owners.
          </p>
        </div>
      </div>
    </div>
  );
}
