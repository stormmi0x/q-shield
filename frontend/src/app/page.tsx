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
    label: "SMART CONTRACT — AUDIT LOGIC & SIGNERS",
    plainVerdict:
      "This address is a smart contract, not a normal single-key wallet. Its quantum safety depends on the contract's code (like ecrecover) and who controls its admin or multisig signer keys.",
    badge: "border-cyan/40 bg-cyan/15 text-cyan",
    bar: "bg-cyan",
  },
  empty_reused: {
    label: "EMPTY BALANCE — OLD KEY EXPOSED",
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
    <div className="w-full space-y-6">
      {/* Hero */}
      <div className="space-y-2.5">
        <div className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-4 py-1.5 text-sm font-medium text-brand">
          <Radar className="h-4 w-4" /> Live Mainnet Inspection · Bitcoin & Ethereum · 100% Read-Only
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-white">
          Check If Any Crypto Wallet or Contract Is Exposed to Quantum Attacks
        </h1>
        <p className="text-base leading-relaxed text-slate-300">
          Paste any public <strong className="text-white">Bitcoin</strong> or{" "}
          <strong className="text-white">Ethereum</strong> address below. Q-Shield inspects live
          blockchain data in real time to show—in plain English—whether its public key is already
          visible on-chain, still hidden behind a hash, or controlled by smart-contract code.
        </p>
      </div>

      {/* Scanner Input Card */}
      <div className="w-full rounded-2xl border border-line bg-card p-6 shadow-xl">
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
            className="rounded-xl border border-line bg-canvas px-4 py-3 text-base text-slate-100 focus:border-brand focus:outline-none"
          >
            <option value="auto">Auto-detect</option>
            <option value="bitcoin">Bitcoin</option>
            <option value="ethereum">Ethereum</option>
          </select>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
            <input
              type="text"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setChain("auto");
              }}
              placeholder="Paste any public Bitcoin (1..., 3..., bc1q..., bc1p...) or Ethereum (0x...) address"
              className="w-full rounded-xl border border-line bg-canvas py-3 pl-12 pr-4 font-mono text-base text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-brand focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !address.trim()}
            className="rounded-xl border border-brand bg-brand px-7 py-3 text-base font-semibold text-canvas transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? "Scanning Mainnet..." : "Scan Address"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-slate-400">
          <span className="inline-flex items-center gap-1.5 text-brand">
            <Lock className="h-4 w-4" /> Public addresses only — private keys &amp; seed phrases are automatically blocked.
          </span>
        </div>

        {samples.length > 0 && (
          <div className="mt-5 border-t border-line/70 pt-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
              <Sparkles className="h-4 w-4 text-brand" /> Click any real mainnet example to test instantly:
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
              {samples.map((s) => (
                <button
                  key={s.address}
                  type="button"
                  onClick={() => {
                    setAddress(s.address);
                    setChain("auto");
                    run(s.address, "auto");
                  }}
                  className={`rounded-xl border p-4 text-left transition ${
                    result?.address.toLowerCase() === s.address.toLowerCase() ||
                    scanningTarget?.toLowerCase() === s.address.toLowerCase()
                      ? "border-brand bg-brand/10 shadow-md shadow-brand/10"
                      : "border-line bg-canvas/75 hover:border-brand/50 hover:bg-canvas"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{s.label}</span>
                    <span className="rounded-md bg-brand/15 px-2 py-0.5 font-mono text-xs font-semibold uppercase text-brand">
                      {s.chain}
                    </span>
                  </div>
                  <div className="mt-2 truncate font-mono text-sm text-cyan">{s.address}</div>
                  <div className="mt-1.5 text-sm leading-snug text-slate-400">{s.why_interesting}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Loading banner */}
      {loading && scanningTarget && (
        <div className="flex items-center gap-3 rounded-2xl border border-brand/40 bg-card p-5 text-base text-slate-100">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span>
            Reading live mainnet state for{" "}
            <code className="font-mono text-cyan">{scanningTarget}</code>…
          </span>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-danger/40 bg-danger/10 p-5 text-base text-danger">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {/* Live Scan Result */}
      {result && (
        <div className="w-full rounded-2xl border border-line bg-card p-6 space-y-5 shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`rounded-full border px-3.5 py-1 text-sm font-bold tracking-wide ${
                    LEVEL_UI[result.exposure_level].badge
                  }`}
                >
                  {LEVEL_UI[result.exposure_level].label}
                </span>
                <span className="rounded-full border border-line px-3 py-1 text-sm uppercase text-slate-200">
                  {result.chain}
                </span>
                <span className="text-sm font-medium text-slate-300">{result.address_type}</span>
                <span className="rounded bg-white/5 px-2.5 py-0.5 font-mono text-xs text-slate-400">
                  {result.checksum_status}
                </span>
                {result.cache_hit && (
                  <span className="rounded bg-brand/10 px-2.5 py-0.5 font-mono text-xs text-brand">
                    30s cache
                  </span>
                )}
              </div>
              <div className="break-all font-mono text-base font-medium text-white">
                {result.address}
              </div>
            </div>

            <div className="flex flex-col items-end gap-2.5">
              <div className="text-right">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Exposure Score
                </div>
                <div className="font-mono text-3xl font-bold text-white">
                  {result.exposure_score}
                  <span className="text-base text-slate-400">/100</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = `${window.location.origin}/?address=${encodeURIComponent(result.address)}`;
                    navigator.clipboard?.writeText(shareUrl);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan/40 bg-cyan/10 px-3.5 py-2 text-sm font-medium text-cyan hover:bg-cyan/20"
                >
                  <Link2 className="h-4 w-4" /> {copiedLink ? "Link Copied!" : "Copy Share Link"}
                </button>
                <a
                  href={scanReportUrl("pdf", result.address, result.chain)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-brand/40 bg-brand/10 px-3.5 py-2 text-sm font-medium text-brand hover:bg-brand/20"
                >
                  <Download className="h-4 w-4" /> Server-Verified PDF
                </a>
                <a
                  href={scanReportUrl("csv", result.address, result.chain)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-brand"
                >
                  <Download className="h-4 w-4" /> CSV
                </a>
              </div>
            </div>
          </div>

          {/* Plain-English Verdict Box */}
          <div className="rounded-xl border border-line bg-canvas/80 p-4 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-brand">
              What This Means In Plain English
            </div>
            <p className="text-[15px] leading-relaxed text-slate-100">
              {LEVEL_UI[result.exposure_level].plainVerdict}
            </p>
            <p className="text-sm text-slate-400">{result.summary}</p>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-canvas">
            <div
              className={`h-full transition-all ${LEVEL_UI[result.exposure_level].bar}`}
              style={{ width: `${result.exposure_score}%` }}
            />
          </div>

          {/* Telemetry */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-line bg-canvas/75 p-4">
              <div className="text-sm text-slate-400">Public Key On-Chain</div>
              <div className="mt-1.5 flex items-center gap-1.5 text-base font-semibold">
                {result.pubkey_exposed_on_chain ? (
                  <span className="inline-flex items-center gap-1.5 text-danger">
                    <ShieldAlert className="h-4 w-4" /> Visible / Exposed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-brand">
                    <ShieldCheck className="h-4 w-4" /> Hidden / Not EOA
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/75 p-4">
              <div className="text-sm text-slate-400">Confirmed Balance</div>
              <div className="mt-1.5 font-mono text-base font-semibold text-white">
                {result.balance_native.toLocaleString(undefined, { maximumFractionDigits: 8 })}{" "}
                {result.balance_unit}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/75 p-4">
              <div className="text-sm text-slate-400">
                {result.chain === "bitcoin" ? "Spent Outputs (Mempool)" : "Outgoing Transactions"}
              </div>
              <div className="mt-1.5 font-mono text-base font-semibold text-cyan">
                {result.outgoing_tx_count.toLocaleString()}
                {result.chain === "bitcoin" ? ` (${result.mempool_outgoing_count} pending)` : ""}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas/75 p-4">
              <div className="text-sm text-slate-400">Verified Live From</div>
              <div className="mt-1.5 text-sm font-medium text-slate-100">{result.data_source}</div>
            </div>
          </div>

          {/* EVM Bytecode Audit Panel */}
          {result.contract_audit && (
            <div className="rounded-xl border border-cyan/30 bg-cyan/5 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-cyan">
                  <Code2 className="h-4 w-4" /> Smart Contract &amp; Delegation Code Inspection
                </div>
                <span className="font-mono text-sm text-slate-300">
                  Scanned {result.contract_audit.bytecode_bytes.toLocaleString()} bytes of bytecode
                </span>
              </div>

              {result.contract_audit.eip7702_delegate_target && (
                <div className="text-sm text-slate-200">
                  <strong className="text-white">EIP-7702 Delegate Target:</strong>{" "}
                  <code className="font-mono text-cyan">
                    {result.contract_audit.eip7702_delegate_target}
                  </code>
                </div>
              )}
              {result.contract_audit.eip1967_implementation && (
                <div className="text-sm text-slate-200">
                  <strong className="text-white">EIP-1967 Proxy Implementation:</strong>{" "}
                  <code className="font-mono text-cyan">
                    {result.contract_audit.eip1967_implementation}
                  </code>
                </div>
              )}

              <div>
                <div className="mb-2 text-sm font-medium text-slate-200">
                  Classical Cryptographic Precompiles Found in Code:
                </div>
                {result.contract_audit.classical_precompiles.length > 0 ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {result.contract_audit.classical_precompiles.map((p) => (
                      <div
                        key={p.address_hex}
                        className="rounded-lg border border-warn/40 bg-canvas/80 p-3 text-sm"
                      >
                        <div className="font-mono font-semibold text-warn">{p.name}</div>
                        <div className="mt-0.5 text-xs text-slate-300">{p.quantum_note}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-brand">
                    No direct ecrecover (0x01), BN254 (0x06–0x08), KZG (0x0a), or BLS12-381 precompile calls found.
                  </div>
                )}
              </div>

              {result.contract_audit.safe_owners.length > 0 && (
                <div>
                  <div className="mb-2 text-sm font-medium text-slate-200">
                    Gnosis Safe Signer Wallets ({result.contract_audit.safe_owners.length}):
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {result.contract_audit.safe_owners.map((o) => (
                      <div
                        key={o.address}
                        className="flex items-center justify-between rounded-lg border border-line bg-canvas/80 px-3.5 py-2.5 text-sm"
                      >
                        <span className="truncate font-mono text-slate-200">{o.address}</span>
                        <span
                          className={`ml-2 shrink-0 rounded px-2.5 py-0.5 font-mono text-xs ${
                            o.pubkey_exposed
                              ? "bg-danger/15 text-danger"
                              : "bg-brand/15 text-brand"
                          }`}
                        >
                          {o.pubkey_exposed ? `Exposed (nonce ${o.nonce})` : "Nonce 0"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Evidence & Hardening */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-line/80 bg-canvas/60 p-5">
              <h2 className="mb-2.5 text-sm font-semibold uppercase tracking-wider text-cyan">
                On-Chain Technical Evidence
              </h2>
              <ul className="list-disc space-y-2 pl-5 text-sm text-slate-200">
                {result.technical_evidence.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-line/80 bg-canvas/60 p-5">
              <h2 className="mb-2.5 text-sm font-semibold uppercase tracking-wider text-brand">
                What You Can Do Next
              </h2>
              <ul className="space-y-2 text-sm text-slate-200">
                {result.recommendations.map((r) => (
                  <li key={r} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="text-sm text-slate-400">{result.caveat}</p>
        </div>
      )}

      {/* Easy-to-Understand Visual Guide (fills the page meaningfully so users instantly understand the tool) */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-brand/30 bg-card/90 p-5 space-y-2">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-brand">
            <ShieldCheck className="h-5 w-5" /> Hash-Protected (Lower Exposure)
          </div>
          <p className="text-sm leading-relaxed text-slate-300">
            A brand-new Bitcoin (<code className="font-mono text-cyan">bc1q...</code> or{" "}
            <code className="font-mono text-cyan">1...</code>) or receive-only Ethereum address that
            has <strong>never sent funds out</strong> only publishes a hash of its key. Future
            quantum computers cannot easily reverse that hash until you spend.
          </p>
        </div>

        <div className="rounded-2xl border border-danger/30 bg-card/90 p-5 space-y-2">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-danger">
            <ShieldAlert className="h-5 w-5" /> Public Key Exposed (Higher Exposure)
          </div>
          <p className="text-sm leading-relaxed text-slate-300">
            Reusing a Bitcoin address after spending, using Taproot (
            <code className="font-mono text-cyan">bc1p...</code>), holding historical P2PK coins, or
            sending even <strong>1 outgoing Ethereum transaction</strong> publishes your raw{" "}
            <code className="font-mono text-cyan">secp256k1</code> public key permanently on-chain.
          </p>
        </div>

        <div className="rounded-2xl border border-cyan/30 bg-card/90 p-5 space-y-2">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-cyan">
            <HelpCircle className="h-5 w-5" /> Smart Contracts &amp; Safe Multisigs
          </div>
          <p className="text-sm leading-relaxed text-slate-300">
            Smart contracts don&apos;t have a normal wallet private key. Q-Shield inspects their
            live bytecode for classical cryptography (like{" "}
            <code className="font-mono text-cyan">ecrecover</code>,{" "}
            <code className="font-mono text-cyan">BN254</code>,{" "}
            <code className="font-mono text-cyan">KZG</code>) and checks whether Gnosis Safe owners
            or EIP-7702 delegates are exposed.
          </p>
        </div>
      </div>
    </div>
  );
}
