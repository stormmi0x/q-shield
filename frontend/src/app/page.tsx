"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Search,
} from "lucide-react";
import {
  fetchLeaderboard,
  fetchSamples,
  scanAddress,
  scanReportUrl,
  type AddressScanResult,
  type ExposureLevel,
  type LeaderboardEntry,
  type SampleAddress,
} from "@/lib/api";

type ResultTab = "summary" | "contract" | "evidence" | "json";

const LEVEL_META: Record<
  ExposureLevel,
  {
    title: string;
    short: string;
    verdict: string;
    color: string;
    pill: string;
    bar: string;
  }
> = {
  high_pubkey_exposed: {
    title: "Public key exposed on-chain",
    short: "Exposed",
    verdict:
      "The raw secp256k1 public key is already visible on the public ledger. Current quantum hardware cannot break it yet, but exposed keys are the primary future target of Shor's algorithm.",
    color: "text-danger",
    pill: "bg-danger/15 text-danger",
    bar: "bg-danger",
  },
  hash_protected: {
    title: "Hash-protected until spend",
    short: "Protected",
    verdict:
      "No raw public key has been revealed on-chain — only a cryptographic hash is visible. Keep this address receive-only until you are ready to move funds.",
    color: "text-safe",
    pill: "bg-safe/15 text-safe",
    bar: "bg-safe",
  },
  smart_contract_dependent: {
    title: "Smart contract audit",
    short: "Contract",
    verdict:
      "This address holds contract bytecode rather than a single EOA key. Quantum exposure depends on classical precompiles (ecrecover, BN254, KZG) and admin or multisig signer keys.",
    color: "text-cyan",
    pill: "bg-cyan/15 text-cyan",
    bar: "bg-cyan",
  },
  empty_reused: {
    title: "Empty — previous key exposed",
    short: "Empty reused",
    verdict:
      "Current native balance is 0, so no native funds are exposed here right now — however, the raw public key was revealed by an earlier spend. Do not send new funds back to it.",
    color: "text-warn",
    pill: "bg-warn/15 text-warn",
    bar: "bg-warn",
  },
  empty_unused: {
    title: "Unused address",
    short: "Unused",
    verdict:
      "No transaction history and no exposed public key were observed on-chain. Never reuse an address after spending from it.",
    color: "text-slate-300",
    pill: "bg-white/10 text-slate-200",
    bar: "bg-slate-400",
  },
};

const PRESET_NAMES: Record<string, string> = {
  "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa": "Genesis BTC",
  "bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr": "Taproot",
  "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045": "vitalik.eth",
  "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2": "WETH",
};

function explorerUrl(chain: "bitcoin" | "ethereum", address: string): string {
  return chain === "bitcoin"
    ? `https://mempool.space/address/${encodeURIComponent(address)}`
    : `https://etherscan.io/address/${encodeURIComponent(address)}`;
}

export default function ScannerPage() {
  const [address, setAddress] = useState("");
  const [samples, setSamples] = useState<SampleAddress[]>([]);
  const [watchlist, setWatchlist] = useState<LeaderboardEntry[]>([]);
  const [result, setResult] = useState<AddressScanResult | null>(null);
  const [tab, setTab] = useState<ResultTab>("summary");
  const [loading, setLoading] = useState(false);
  const [scanningTarget, setScanningTarget] = useState<string | null>(null);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const reqIdRef = useRef(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetchSamples().then(setSamples).catch(() => {});
    fetchLeaderboard()
      .then((d) => setWatchlist(d.entries.slice(0, 5)))
      .catch(() => {});

    const urlAddr = new URLSearchParams(window.location.search).get("address");
    if (urlAddr && urlAddr.trim()) {
      setAddress(urlAddr.trim());
      run(urlAddr.trim());
    }
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (addrOverride?: string) => {
    const target = (addrOverride ?? address).trim();
    if (!target) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++reqIdRef.current;

    setLoading(true);
    setScanningTarget(target);
    setError(null);
    setResult(null);
    setTab("summary");

    try {
      const data = await scanAddress(target, "auto", controller.signal);
      if (reqId !== reqIdRef.current) return;
      setResult(data);
      const nextUrl = `${window.location.pathname}?address=${encodeURIComponent(data.address)}`;
      window.history.replaceState(null, "", nextUrl);
      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 50);
    } catch (e: unknown) {
      if (reqId !== reqIdRef.current) return;
      if (e instanceof Error && e.name === "AbortError") return;
      setResult(null);
      setError(e instanceof Error ? e.message : "Inspection failed");
    } finally {
      if (reqId === reqIdRef.current) {
        setLoading(false);
        setScanningTarget(null);
      }
    }
  };

  const handlePaste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) {
        setAddress(text);
        inputRef.current?.focus();
      }
    } catch {
      inputRef.current?.focus();
    }
  };

  const meta = result ? LEVEL_META[result.exposure_level] : null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 sm:space-y-12">
      {/* Centered Explorer Search Hero (Distinct from RobinShield) */}
      <section className="mx-auto max-w-2xl pt-2 text-center sm:pt-6">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-white sm:text-4xl">
          Post-Quantum Address Explorer
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-slate-400 sm:text-base">
          Inspect live Bitcoin &amp; Ethereum public-key exposure and EVM bytecode. Read-only — no
          wallet connect, private keys blocked.
        </p>

        {/* Centered Unified Command Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
          className="mt-6 flex flex-col gap-2 rounded-xl border border-line bg-card p-1.5 text-left transition focus-within:border-brand sm:flex-row sm:items-center"
        >
          <div className="relative flex flex-1 items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-500" />
            <input
              ref={inputRef}
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Bitcoin (1..., bc1...) or Ethereum (0x...) address"
              className="h-11 w-full bg-transparent pl-9 pr-14 font-mono text-base text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handlePaste}
              className="absolute right-1.5 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-white/[0.06] hover:text-white"
            >
              Paste
            </button>
          </div>
          <button
            type="submit"
            disabled={loading || !address.trim()}
            className="h-11 w-full shrink-0 rounded-lg bg-accent px-5 text-sm font-medium text-white transition hover:bg-[#4f46e5] disabled:opacity-45 sm:w-auto"
          >
            {loading ? "Inspecting…" : "Inspect"}
          </button>
        </form>

        {/* Quick Preset Chips */}
        {samples.length > 0 && (
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5 text-xs">
            <span className="text-slate-500">Examples:</span>
            {samples.map((s) => {
              const active =
                result?.address.toLowerCase() === s.address.toLowerCase() ||
                scanningTarget?.toLowerCase() === s.address.toLowerCase();
              return (
                <button
                  key={s.address}
                  type="button"
                  onClick={() => {
                    setAddress(s.address);
                    run(s.address);
                  }}
                  className={`rounded-md px-2.5 py-1 transition ${
                    active
                      ? "bg-accent/20 text-white"
                      : "bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white"
                  }`}
                >
                  {PRESET_NAMES[s.address] ?? s.label}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Loading Indicator */}
      {loading && scanningTarget && (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-card px-4 py-3.5 text-sm text-slate-200">
          <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span className="min-w-0 truncate">
            Reading mainnet state for <code className="font-mono text-white">{scanningTarget}</code>…
          </span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/[0.08] px-4 py-3.5 text-sm text-danger">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tabbed Inspection Workspace (Super Compact on iOS, Distinct from RobinShield) */}
      {result && meta && (
        <section
          ref={resultRef}
          className="overflow-hidden rounded-xl border border-line bg-card"
        >
          {/* Compact Top Identity & Score Bar */}
          <div className="flex flex-col gap-4 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded px-2 py-0.5 text-xs font-medium ${meta.pill}`}>
                  {meta.short}
                </span>
                <span className="text-xs uppercase text-slate-400">{result.chain}</span>
                <span className="text-xs text-slate-500">·</span>
                <span className="truncate text-xs text-slate-300">{result.address_type}</span>
              </div>

              <div className="break-all font-mono text-sm text-white sm:text-[15px]">
                {result.address}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(result.address);
                    setCopiedAddr(true);
                    setTimeout(() => setCopiedAddr(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                >
                  <Copy className="h-3.5 w-3.5" /> {copiedAddr ? "Copied" : "Copy"}
                </button>
                <a
                  href={explorerUrl(result.chain, result.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-brand hover:underline"
                >
                  {result.chain === "bitcoin" ? "Mempool" : "Etherscan"}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = `${window.location.origin}/?address=${encodeURIComponent(result.address)}`;
                    navigator.clipboard?.writeText(shareUrl);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                >
                  <Link2 className="h-3.5 w-3.5" /> {copiedLink ? "Link copied" : "Share"}
                </button>
                <a
                  href={scanReportUrl("pdf", result.address, result.chain)}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" /> PDF
                </a>
                <a
                  href={scanReportUrl("csv", result.address, result.chain)}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </a>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-line pt-3 sm:block sm:border-0 sm:pt-0 sm:text-right">
              <div className="text-xs text-slate-400">Quantum exposure</div>
              <div className={`font-mono text-2xl font-semibold sm:text-3xl ${meta.color}`}>
                {result.exposure_score}
                <span className="text-xs font-normal text-slate-500">/100</span>
              </div>
              <div className="mt-1 hidden h-1 w-28 overflow-hidden rounded-full bg-white/10 sm:block">
                <div className={`h-full ${meta.bar}`} style={{ width: `${result.exposure_score}%` }} />
              </div>
            </div>
          </div>

          {/* Segmented Tab Strip (Keeps Mobile Short & Clean) */}
          <div className="flex gap-1 overflow-x-auto border-b border-line bg-canvas/40 px-3 pt-2 sm:px-5">
            {(
              [
                { id: "summary", label: "Summary" },
                ...(result.contract_audit ? [{ id: "contract", label: "Contract Audit" }] : []),
                { id: "evidence", label: `Evidence (${result.technical_evidence.length})` },
                { id: "json", label: "Raw JSON" },
              ] as Array<{ id: ResultTab; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`shrink-0 border-b-2 px-3 py-2 text-xs font-medium transition sm:text-sm ${
                  tab === t.id
                    ? "border-brand text-white"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="p-4 sm:p-5">
            {tab === "summary" && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <div className={`text-sm font-semibold ${meta.color}`}>{meta.title}</div>
                  <p className="text-sm leading-relaxed text-slate-200">{meta.verdict}</p>
                  <p className="text-xs text-slate-400">{result.summary}</p>
                </div>

                <dl className="grid grid-cols-2 gap-4 border-y border-line py-4 sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-slate-500">Public key</dt>
                    <dd
                      className={`mt-0.5 text-sm font-medium ${
                        result.pubkey_exposed_on_chain ? "text-danger" : "text-safe"
                      }`}
                    >
                      {result.pubkey_exposed_on_chain ? "Exposed" : "Hidden"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Balance</dt>
                    <dd className="mt-0.5 truncate font-mono text-sm text-white">
                      {result.balance_native.toLocaleString(undefined, { maximumFractionDigits: 6 })}{" "}
                      {result.balance_unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">
                      {result.chain === "bitcoin" ? "Spent outputs" : "Outgoing txs"}
                    </dt>
                    <dd className="mt-0.5 font-mono text-sm text-white">
                      {result.outgoing_tx_count.toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Source</dt>
                    <dd className="mt-0.5 truncate text-xs text-slate-300 sm:text-sm">
                      {result.data_source}
                    </dd>
                  </div>
                </dl>

                <div>
                  <h3 className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Recommended actions
                  </h3>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300 sm:text-sm">
                    {result.recommendations.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>

                <p className="text-xs text-slate-500">{result.caveat}</p>
              </div>
            )}

            {tab === "contract" && result.contract_audit && (
              <div className="space-y-4 text-xs sm:text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                  <span>Audited EVM bytecode</span>
                  <span className="font-mono text-white">
                    {result.contract_audit.bytecode_bytes.toLocaleString()} bytes
                  </span>
                </div>

                {result.contract_audit.eip7702_delegate_target && (
                  <div className="break-all">
                    <span className="text-slate-400">EIP-7702 delegate:</span>{" "}
                    <code className="font-mono text-cyan">
                      {result.contract_audit.eip7702_delegate_target}
                    </code>
                  </div>
                )}

                {result.contract_audit.eip1967_implementation && (
                  <div className="break-all">
                    <span className="text-slate-400">EIP-1967 proxy implementation:</span>{" "}
                    <code className="font-mono text-cyan">
                      {result.contract_audit.eip1967_implementation}
                    </code>
                  </div>
                )}

                <div>
                  <div className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-400">
                    Classical precompiles
                  </div>
                  {result.contract_audit.classical_precompiles.length > 0 ? (
                    <ul className="divide-y divide-line rounded-lg border border-line">
                      {result.contract_audit.classical_precompiles.map((p) => (
                        <li key={p.address_hex} className="p-3">
                          <div className="font-mono font-medium text-warn">{p.name}</div>
                          <div className="mt-0.5 text-xs text-slate-400">{p.quantum_note}</div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-safe">
                      No direct ecrecover (0x01), BN254, KZG, or BLS12-381 calls detected.
                    </p>
                  )}
                </div>

                {result.contract_audit.safe_owners.length > 0 && (
                  <div>
                    <div className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-400">
                      Gnosis Safe owners ({result.contract_audit.safe_owners.length})
                    </div>
                    <div className="divide-y divide-line rounded-lg border border-line">
                      {result.contract_audit.safe_owners.map((o) => (
                        <div
                          key={o.address}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                        >
                          <span className="truncate font-mono text-slate-200">{o.address}</span>
                          <span
                            className={`shrink-0 font-mono ${
                              o.pubkey_exposed ? "text-danger" : "text-safe"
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

            {tab === "evidence" && (
              <ul className="list-disc space-y-2 pl-4 text-xs leading-relaxed text-slate-200 sm:text-sm">
                {result.technical_evidence.map((e) => (
                  <li key={e} className="break-words">
                    {e}
                  </li>
                ))}
              </ul>
            )}

            {tab === "json" && (
              <pre className="max-h-80 overflow-auto rounded-lg bg-canvas p-3 font-mono text-xs text-slate-300">
                {JSON.stringify(result, null, 2)}
              </pre>
            )}
          </div>
        </section>
      )}

      {/* Live Mainnet Watchlist (Real Live Data — Distinct from RobinShield's static marketing sections) */}
      {watchlist.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Live mainnet watchlist</h2>
            <Link
              href="/leaderboard"
              className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
            {watchlist
              .filter((w) => w.ok && w.scan)
              .map((w) => {
                const scan = w.scan!;
                const lvl = LEVEL_META[scan.exposure_level];
                return (
                  <button
                    key={w.address}
                    type="button"
                    onClick={() => {
                      setAddress(w.address);
                      setError(null);
                      setTab("summary");
                      setResult(scan);
                      const nextUrl = `${window.location.pathname}?address=${encodeURIComponent(scan.address)}`;
                      window.history.replaceState(null, "", nextUrl);
                      setTimeout(() => {
                        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }, 40);
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-white">{w.label}</span>
                        <span className="shrink-0 text-[11px] uppercase text-slate-500">
                          {w.chain}
                        </span>
                      </div>
                      <div className="truncate font-mono text-xs text-slate-400">{w.address}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span
                        className={`hidden rounded px-2 py-0.5 text-[11px] font-medium sm:inline ${lvl.pill}`}
                      >
                        {lvl.short}
                      </span>
                      <span className={`font-mono text-sm font-semibold ${lvl.color}`}>
                        {scan.exposure_score}
                      </span>
                    </div>
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {/* Compact Tools Directory (Links to PostQScan's interactive modules) */}
      <section className="grid gap-3 border-t border-line pt-6 sm:grid-cols-3">
        <Link
          href="/simulator"
          className="group rounded-xl border border-line bg-card/60 p-4 transition hover:border-brand/50"
        >
          <div className="flex items-center justify-between text-sm font-medium text-white">
            <span>Protocol TPS Simulator</span>
            <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-brand" />
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Model SegWit weight, EVM gas, and Solana&apos;s 1,232-byte MTU under ML-DSA.
          </p>
        </Link>

        <Link
          href="/lab"
          className="group rounded-xl border border-line bg-card/60 p-4 transition hover:border-brand/50"
        >
          <div className="flex items-center justify-between text-sm font-medium text-white">
            <span>NIST Cryptography Lab</span>
            <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-brand" />
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Generate keys, sign, verify, and benchmark live ML-DSA &amp; ML-KEM.
          </p>
        </Link>

        <Link
          href="/chains"
          className="group rounded-xl border border-line bg-card/60 p-4 transition hover:border-brand/50"
        >
          <div className="flex items-center justify-between text-sm font-medium text-white">
            <span>8-Chain Readiness</span>
            <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-brand" />
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Compare post-quantum migration across BTC, ETH, SOL, ADA, ALGO, DOT, NEAR &amp; QRL.
          </p>
        </Link>
      </section>
    </div>
  );
}
