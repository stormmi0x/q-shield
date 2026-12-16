"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
} from "lucide-react";
import {
  fetchSamples,
  scanAddress,
  scanReportUrl,
  type AddressScanResult,
  type ExposureLevel,
  type SampleAddress,
} from "@/lib/api";

const RECENT_STORAGE_KEY = "postqscan_recent_v1";

interface RecentScanItem {
  address: string;
  chain: "bitcoin" | "ethereum";
  address_type: string;
  exposure_level: ExposureLevel;
  exposure_score: number;
}

type CheckMark = "ok" | "warn" | "bad";

interface CheckRow {
  name: string;
  mark: CheckMark;
  markLabel: string;
  detail: string;
}

const LEVEL_UI: Record<
  ExposureLevel,
  {
    label: string;
    shortLabel: string;
    plainVerdict: string;
    dot: string;
    bar: string;
    verdictBg: string;
    scoreColor: string;
    borderLeft: string;
  }
> = {
  high_pubkey_exposed: {
    label: "Public key exposed",
    shortLabel: "Exposed",
    plainVerdict:
      "The raw secp256k1 public key for this address is already visible on-chain. Today's quantum hardware cannot break it yet, but exposed keys are the primary target once cryptographically relevant quantum computers arrive.",
    dot: "bg-danger",
    bar: "bg-danger",
    verdictBg: "bg-danger/[0.08] border-danger/25",
    scoreColor: "text-danger",
    borderLeft: "border-l-danger",
  },
  hash_protected: {
    label: "Hash-protected until spend",
    shortLabel: "Protected",
    plainVerdict:
      "No raw public key has been revealed on-chain yet — only a cryptographic hash is visible. Keep this address receive-only until you are ready to move funds.",
    dot: "bg-safe",
    bar: "bg-safe",
    verdictBg: "bg-safe/[0.08] border-safe/25",
    scoreColor: "text-safe",
    borderLeft: "border-l-safe",
  },
  smart_contract_dependent: {
    label: "Smart contract audit",
    shortLabel: "Contract",
    plainVerdict:
      "This address is a smart contract rather than a single-key wallet. Its quantum exposure depends on its bytecode (such as ecrecover or pairing precompiles) and who holds its admin or multisig signer keys.",
    dot: "bg-cyan",
    bar: "bg-cyan",
    verdictBg: "bg-cyan/[0.08] border-cyan/25",
    scoreColor: "text-cyan",
    borderLeft: "border-l-cyan",
  },
  empty_reused: {
    label: "Empty — previous key exposed",
    shortLabel: "Empty reused",
    plainVerdict:
      "This address holds 0 native balance right now, so no native funds are sitting here — but its public key was already exposed earlier. Avoid sending new funds back to it.",
    dot: "bg-warn",
    bar: "bg-warn",
    verdictBg: "bg-warn/[0.08] border-warn/25",
    scoreColor: "text-warn",
    borderLeft: "border-l-warn",
  },
  empty_unused: {
    label: "Fresh & unused",
    shortLabel: "Unused",
    plainVerdict:
      "No transaction history and no exposed public key were observed. Best practice is to never reuse an address after spending from it.",
    dot: "bg-slate-400",
    bar: "bg-slate-400",
    verdictBg: "bg-white/[0.03] border-line",
    scoreColor: "text-slate-200",
    borderLeft: "border-l-slate-500",
  },
};

const MARK_STYLES: Record<CheckMark, string> = {
  ok: "text-safe bg-safe/10",
  warn: "text-warn bg-warn/10",
  bad: "text-danger bg-danger/10",
};

const SHORT_SAMPLE_LABELS: Record<string, string> = {
  "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa": "Bitcoin Genesis",
  "bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr": "Taproot (bc1p)",
  "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045": "vitalik.eth",
  "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2": "WETH Contract",
};

function explorerUrl(chain: "bitcoin" | "ethereum", address: string): string {
  return chain === "bitcoin"
    ? `https://mempool.space/address/${encodeURIComponent(address)}`
    : `https://etherscan.io/address/${encodeURIComponent(address)}`;
}

function buildChecks(r: AddressScanResult): CheckRow[] {
  const rows: CheckRow[] = [
    {
      name: "Public key",
      mark: r.pubkey_exposed_on_chain ? "bad" : "ok",
      markLabel: r.pubkey_exposed_on_chain ? "Exposed" : "OK",
      detail: r.pubkey_exposed_on_chain
        ? "Raw secp256k1 key is recoverable or directly embedded on-chain"
        : "Hidden behind a hash or contract",
    },
    {
      name: "Address format",
      mark: r.checksum_status === "invalid_checksum" ? "bad" : "ok",
      markLabel: r.checksum_status === "invalid_checksum" ? "Risk" : "OK",
      detail: `${r.address_type} · ${r.checksum_status.replaceAll("_", " ")}`,
    },
    {
      name: r.chain === "bitcoin" ? "Spent outputs" : "Outgoing txs",
      mark: r.outgoing_tx_count > 0 ? (r.pubkey_exposed_on_chain ? "bad" : "warn") : "ok",
      markLabel: r.outgoing_tx_count > 0 ? (r.pubkey_exposed_on_chain ? "Exposed" : "Check") : "OK",
      detail:
        r.outgoing_tx_count > 0
          ? `${r.outgoing_tx_count.toLocaleString()} outgoing spend(s) observed`
          : "0 outgoing transactions",
    },
    {
      name: "Mempool spends",
      mark: r.mempool_outgoing_count > 0 ? "bad" : "ok",
      markLabel: r.mempool_outgoing_count > 0 ? "Exposed" : "OK",
      detail:
        r.mempool_outgoing_count > 0
          ? `${r.mempool_outgoing_count} unconfirmed spend(s) currently broadcasting`
          : "None pending in mempool",
    },
  ];

  if (r.contract_audit) {
    const preCount = r.contract_audit.classical_precompiles.length;
    rows.push({
      name: "EVM precompiles",
      mark: preCount > 0 ? "warn" : "ok",
      markLabel: preCount > 0 ? "Check" : "OK",
      detail:
        preCount > 0
          ? `Calls ${r.contract_audit.classical_precompiles.map((p) => p.name).join(", ")}`
          : `No ecrecover, BN254, KZG, or BLS12-381 calls in ${r.contract_audit.bytecode_bytes.toLocaleString()} B`,
    });

    const exposedOwners = r.contract_audit.safe_owners.filter((o) => o.pubkey_exposed).length;
    rows.push({
      name: "Delegation / Safe",
      mark:
        exposedOwners > 0
          ? "bad"
          : r.contract_audit.eip7702_delegate_target || r.contract_audit.eip1967_implementation
            ? "warn"
            : "ok",
      markLabel:
        exposedOwners > 0
          ? "Exposed"
          : r.contract_audit.eip7702_delegate_target || r.contract_audit.eip1967_implementation
            ? "Check"
            : "OK",
      detail:
        r.contract_audit.safe_owners.length > 0
          ? `Gnosis Safe · ${exposedOwners}/${r.contract_audit.safe_owners.length} owners exposed`
          : r.contract_audit.eip7702_delegate_target
            ? `EIP-7702 delegate ${r.contract_audit.eip7702_delegate_target.slice(0, 10)}…${r.contract_audit.eip7702_delegate_target.slice(-6)}`
            : r.contract_audit.eip1967_implementation
              ? `EIP-1967 proxy ${r.contract_audit.eip1967_implementation.slice(0, 10)}…${r.contract_audit.eip1967_implementation.slice(-6)}`
              : "Direct contract bytecode",
    });
  }

  return rows;
}

export default function ScannerPage() {
  const [address, setAddress] = useState("");
  const [samples, setSamples] = useState<SampleAddress[]>([]);
  const [recent, setRecent] = useState<RecentScanItem[]>([]);
  const [result, setResult] = useState<AddressScanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanningTarget, setScanningTarget] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetchSamples().then(setSamples).catch(() => {});
    try {
      const saved = localStorage.getItem(RECENT_STORAGE_KEY);
      if (saved) setRecent(JSON.parse(saved));
    } catch {
      /* ignore */
    }
    const urlAddr = new URLSearchParams(window.location.search).get("address");
    if (urlAddr && urlAddr.trim()) {
      setAddress(urlAddr.trim());
      run(urlAddr.trim());
    }
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveRecent = (data: AddressScanResult) => {
    const item: RecentScanItem = {
      address: data.address,
      chain: data.chain,
      address_type: data.address_type,
      exposure_level: data.exposure_level,
      exposure_score: data.exposure_score,
    };
    setRecent((prev) => {
      const next = [item, ...prev.filter((x) => x.address.toLowerCase() !== item.address.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const run = async (addrOverride?: string) => {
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
      const data = await scanAddress(target, "auto", controller.signal);
      if (reqId !== requestIdRef.current) return;
      setResult(data);
      saveRecent(data);
      const nextUrl = `${window.location.pathname}?address=${encodeURIComponent(data.address)}`;
      window.history.replaceState(null, "", nextUrl);
      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 60);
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

  const checks = result ? buildChecks(result) : [];

  return (
    <div className="w-full space-y-10 sm:space-y-14">
      {/* Clean Editorial Hero — Airy on iOS, 2-column with subtle preview on desktop */}
      <section className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-5 lg:col-span-7">
          <p className="text-sm font-medium text-brand">
            Bitcoin &amp; Ethereum · Post-quantum exposure scanner
          </p>

          <h1 className="max-w-xl text-3xl font-semibold leading-[1.12] tracking-[-0.03em] text-white sm:text-5xl">
            Check if a wallet&apos;s public key is exposed.
          </h1>

          <p className="max-w-xl text-[15px] leading-relaxed text-slate-400 sm:text-base">
            Paste any public Bitcoin or Ethereum address. PostQScan inspects live mainnet history
            and EVM bytecode to see whether your raw <code className="text-slate-200">secp256k1</code>{" "}
            key is already visible on-chain or still shielded behind a hash.
          </p>

          {/* Single Clean Scan Bar (like RobinShield, zero extra dropdown clutter) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run();
            }}
            className="flex max-w-2xl flex-col gap-2 rounded-xl border border-line bg-card p-1.5 transition focus-within:border-brand/70 sm:flex-row sm:items-center"
          >
            <div className="relative flex flex-1 items-center">
              <input
                ref={inputRef}
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Paste 1..., bc1..., or 0x... address"
                className="h-12 w-full bg-transparent pl-3.5 pr-16 font-mono text-base text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handlePaste}
                className="absolute right-2 rounded-md px-2.5 py-1 text-xs font-medium text-slate-400 hover:bg-white/[0.06] hover:text-white"
              >
                Paste
              </button>
            </div>
            <button
              type="submit"
              disabled={loading || !address.trim()}
              className="h-12 w-full shrink-0 rounded-lg bg-accent px-6 text-[15px] font-medium text-white transition hover:bg-[#6d28d9] disabled:opacity-45 sm:w-auto"
            >
              {loading ? "Scanning…" : "Scan address"}
            </button>
          </form>

          {/* Compact Trust Strip */}
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-400 sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-brand" /> No wallet needed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-brand" /> Read-only
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-brand" /> Private keys blocked
            </span>
          </div>

          {/* Ultra-Compact Sample Row (takes 1 line instead of 4 big mobile cards!) */}
          {samples.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="text-slate-500">Try:</span>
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
                    className={`rounded-md border px-2.5 py-1 transition ${
                      active
                        ? "border-brand/60 bg-accent/15 text-white"
                        : "border-line text-slate-300 hover:border-slate-500 hover:text-white"
                    }`}
                  >
                    {SHORT_SAMPLE_LABELS[s.address] ?? s.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop-only Restrained Example Report Card (hidden on mobile so iPhone stays ultra-clean) */}
        <figure className="hidden overflow-hidden rounded-xl border border-line bg-card lg:col-span-5 lg:block">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5 text-xs text-slate-400">
            <span className="font-medium text-slate-300">Example report</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-safe" /> Live mainnet data
            </span>
          </div>

          <div className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-[15px] font-semibold text-white">Bitcoin Genesis (P2PK)</div>
                <div className="mt-0.5 font-mono text-xs text-slate-400">1A1zP1eP…DivfNa</div>
              </div>
              <div className="text-right">
                <div className="font-mono text-2xl font-semibold text-danger">
                  95<span className="text-xs font-normal text-slate-500">/100</span>
                </div>
                <div className="mt-1.5 h-1 w-24 overflow-hidden rounded-full bg-white/[0.08]">
                  <div className="h-full w-[95%] bg-danger" />
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-danger/25 bg-danger/[0.08] px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-danger">
                <span className="h-2 w-2 rounded-full bg-danger" /> Public key exposed
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Block #0 coinbase exposed a raw 65-byte secp256k1 key permanently on-chain.
              </p>
            </div>

            <dl className="mt-4 divide-y divide-line text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-400">Public key</dt>
                <dd className="flex items-center gap-2 text-slate-200">
                  <span>65-byte P2PK script</span>
                  <span className="rounded bg-danger/10 px-1.5 py-0.5 text-[11px] font-medium text-danger">
                    Exposed
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-400">Checksum</dt>
                <dd className="flex items-center gap-2 text-slate-200">
                  <span>Base58Check</span>
                  <span className="rounded bg-safe/10 px-1.5 py-0.5 text-[11px] font-medium text-safe">
                    OK
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-400">EVM bytecode</dt>
                <dd className="text-slate-300">ecrecover · BN254 · EIP-7702</dd>
              </div>
            </dl>
          </div>

          <figcaption className="border-t border-line px-4 py-2.5 text-[11px] text-slate-500">
            Illustration only. Enter any address to run a live check.
          </figcaption>
        </figure>
      </section>

      {/* Quiet Loading Row */}
      {loading && scanningTarget && (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-card px-4 py-3.5 text-sm text-slate-200">
          <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span className="min-w-0 truncate">
            Checking <code className="font-mono text-white">{scanningTarget}</code>…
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

      {/* Live Scan Result — Flat, Clean, Hairline-Divided (Zero Box-In-Box Clutter) */}
      {result && (
        <article
          ref={resultRef}
          className="w-full overflow-hidden rounded-xl border border-line bg-card"
        >
          {/* Result Header */}
          <div className="flex flex-col gap-4 border-b border-line p-4 sm:flex-row sm:items-start sm:justify-between sm:p-6">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="uppercase tracking-wide text-slate-300">{result.chain}</span>
                <span>·</span>
                <span>{result.address_type}</span>
              </div>

              <div className="break-all font-mono text-sm font-medium text-white sm:text-base">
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

            <div className="flex items-center justify-between border-t border-line pt-3 sm:block sm:min-w-[160px] sm:border-0 sm:pt-0 sm:text-right">
              <div className="text-xs text-slate-400">Exposure score</div>
              <div
                className={`font-mono text-3xl font-semibold leading-tight ${
                  LEVEL_UI[result.exposure_level].scoreColor
                }`}
              >
                {result.exposure_score}
                <span className="text-sm font-normal text-slate-500">/100</span>
              </div>
              <div className="mt-1.5 hidden h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08] sm:block">
                <div
                  className={`h-full transition-all duration-500 ${LEVEL_UI[result.exposure_level].bar}`}
                  style={{ width: `${result.exposure_score}%` }}
                />
              </div>
            </div>
          </div>

          {/* Verdict Strip */}
          <div className={`border-b border-line px-4 py-4 sm:px-6 ${LEVEL_UI[result.exposure_level].verdictBg}`}>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <span className={`h-2 w-2 rounded-full ${LEVEL_UI[result.exposure_level].dot}`} />
              {LEVEL_UI[result.exposure_level].label}
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
              {LEVEL_UI[result.exposure_level].plainVerdict}
            </p>
            <p className="mt-1 text-xs text-slate-400">{result.summary}</p>
          </div>

          {/* Flat Hairline-Divided Telemetry Strip */}
          <div className="grid grid-cols-2 divide-x divide-y divide-line border-b border-line sm:grid-cols-4 sm:divide-y-0">
            <div className="px-4 py-3.5 sm:px-5">
              <div className="text-xs text-slate-400">Public key</div>
              <div
                className={`mt-0.5 text-sm font-medium ${
                  result.pubkey_exposed_on_chain ? "text-danger" : "text-safe"
                }`}
              >
                {result.pubkey_exposed_on_chain ? "Exposed on-chain" : "Hidden"}
              </div>
            </div>
            <div className="px-4 py-3.5 sm:px-5">
              <div className="text-xs text-slate-400">Balance</div>
              <div className="mt-0.5 truncate font-mono text-sm font-medium text-white">
                {result.balance_native.toLocaleString(undefined, { maximumFractionDigits: 6 })}{" "}
                {result.balance_unit}
              </div>
            </div>
            <div className="px-4 py-3.5 sm:px-5">
              <div className="text-xs text-slate-400">
                {result.chain === "bitcoin" ? "Spent outputs" : "Outgoing txs"}
              </div>
              <div className="mt-0.5 font-mono text-sm font-medium text-white">
                {result.outgoing_tx_count.toLocaleString()}
              </div>
            </div>
            <div className="px-4 py-3.5 sm:px-5">
              <div className="text-xs text-slate-400">Data source</div>
              <div className="mt-0.5 truncate text-xs font-medium text-slate-300 sm:text-sm">
                {result.data_source}
              </div>
            </div>
          </div>

          {/* RobinShield-Style Clean Checks List */}
          <div className="border-b border-line px-4 py-5 sm:px-6">
            <h2 className="text-sm font-semibold text-white">Checks</h2>
            <dl className="mt-3 grid gap-x-8 divide-y divide-line sm:grid-cols-2">
              {checks.map((c) => (
                <div key={c.name} className="py-3">
                  <dt className="flex items-center justify-between gap-2 text-sm font-medium text-white">
                    <span>{c.name}</span>
                    <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${MARK_STYLES[c.mark]}`}>
                      {c.markLabel}
                    </span>
                  </dt>
                  <dd className="mt-1 text-xs leading-relaxed text-slate-400">{c.detail}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* EVM Bytecode Audit (only if contract) */}
          {result.contract_audit && (
            <div className="border-b border-line px-4 py-5 sm:px-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">Smart contract bytecode</h2>
                <span className="font-mono text-xs text-slate-400">
                  {result.contract_audit.bytecode_bytes.toLocaleString()} bytes
                </span>
              </div>
              <div className="mt-3 space-y-2 text-xs text-slate-300 sm:text-sm">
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
                    <span className="text-slate-400">EIP-1967 proxy impl:</span>{" "}
                    <code className="font-mono text-cyan">
                      {result.contract_audit.eip1967_implementation}
                    </code>
                  </div>
                )}
                {result.contract_audit.classical_precompiles.length > 0 ? (
                  <ul className="space-y-1.5 pt-1">
                    {result.contract_audit.classical_precompiles.map((p) => (
                      <li key={p.address_hex} className="text-xs text-slate-300">
                        <span className="font-mono font-medium text-warn">{p.name}</span> —{" "}
                        {p.quantum_note}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-safe">
                    No direct ecrecover (0x01), BN254, KZG, or BLS12-381 calls found.
                  </p>
                )}
                {result.contract_audit.safe_owners.length > 0 && (
                  <div className="pt-2">
                    <div className="mb-1.5 text-xs text-slate-400">
                      Gnosis Safe owners ({result.contract_audit.safe_owners.length}):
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
            </div>
          )}

          {/* Evidence & Hardening */}
          <div className="grid gap-6 border-b border-line px-4 py-5 sm:px-6 lg:grid-cols-2">
            <div>
              <h2 className="text-sm font-semibold text-white">On-chain evidence</h2>
              <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300 sm:text-sm">
                {result.technical_evidence.map((e) => (
                  <li key={e} className="break-words">
                    {e}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">What to do next</h2>
              <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300 sm:text-sm">
                {result.recommendations.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Expandable Technical JSON */}
          <details className="border-b border-line px-4 py-3.5 sm:px-6">
            <summary className="cursor-pointer text-xs font-medium text-brand">
              Raw technical details (JSON)
            </summary>
            <pre className="mt-3 max-h-64 overflow-auto rounded-lg border border-line bg-canvas p-3 font-mono text-xs text-slate-400">
              {JSON.stringify(result, null, 2)}
            </pre>
          </details>

          {/* Footer */}
          <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-xs text-slate-500">{result.caveat}</p>
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setAddress("");
                window.history.replaceState(null, "", window.location.pathname);
                inputRef.current?.focus();
              }}
              className="shrink-0 rounded-lg border border-line px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
            >
              Scan another
            </button>
          </div>
        </article>
      )}

      {/* Recently Scanned (only shown after user scans at least 1 address) */}
      {recent.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Recently scanned
            </h2>
            <button
              type="button"
              onClick={() => {
                setRecent([]);
                try {
                  localStorage.removeItem(RECENT_STORAGE_KEY);
                } catch {
                  /* ignore */
                }
              }}
              className="text-xs text-slate-500 hover:text-slate-300"
            >
              Clear
            </button>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {recent.map((item) => {
              const ui = LEVEL_UI[item.exposure_level];
              return (
                <button
                  key={item.address}
                  type="button"
                  onClick={() => {
                    setAddress(item.address);
                    run(item.address);
                  }}
                  className={`flex flex-col gap-0.5 rounded-lg border border-line border-l-2 ${ui.borderLeft} bg-card px-3.5 py-2.5 text-left transition hover:bg-white/[0.03]`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-200">{item.address_type}</span>
                    <span className={`font-mono font-semibold ${ui.scoreColor}`}>
                      {item.exposure_score}/100
                    </span>
                  </div>
                  <div className="truncate font-mono text-xs text-slate-400">{item.address}</div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Minimal Hairline-Divided Coverage Section (Zero Heavy Boxes!) */}
      <section className="border-t border-line pt-8">
        <h2 className="text-lg font-semibold tracking-tight text-white">What every scan checks</h2>
        <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-white">Public-key exposure</h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Detects Bitcoin P2PK, Taproot (<code className="text-slate-300">bc1p</code>), address
              reuse, unconfirmed mempool spends, and Ethereum EOA nonces.
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-white">EVM bytecode &amp; EIP-7702</h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Decodes EIP-7702 delegates, EIP-1967 proxies, Gnosis Safe owners, and classical
              precompiles (<code className="text-slate-300">ecrecover</code>, BN254, KZG).
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-white">Real NIST cryptography</h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Benchmark live FIPS 204 (<code className="text-slate-300">ML-DSA</code>) and FIPS 203 (
              <code className="text-slate-300">ML-KEM</code>) keys and simulate L1 throughput impact.
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-white">Strictly read-only</h3>
            <p className="text-xs leading-relaxed text-slate-400">
              No wallet connection, no signing, and automatic rejection of private keys or seed
              phrases.
            </p>
          </div>
        </div>
      </section>

      {/* Clean Hairline FAQ (no heavy boxed cards) */}
      <section className="border-t border-line pt-8">
        <h2 className="text-lg font-semibold tracking-tight text-white">Questions</h2>
        <div className="mt-3 divide-y divide-line border-t border-b border-line">
          <details className="py-3.5">
            <summary className="cursor-pointer text-sm font-medium text-slate-200 hover:text-white">
              Can quantum computers break my wallet today?
            </summary>
            <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-400 sm:text-sm">
              No. Current quantum computers are far too small to break 256-bit elliptic curves.
              PostQScan measures long-term exposure so you can avoid revealing public keys
              unnecessarily and prepare for post-quantum upgrades.
            </p>
          </details>
          <details className="py-3.5">
            <summary className="cursor-pointer text-sm font-medium text-slate-200 hover:text-white">
              Why does sending 1 transaction expose my public key?
            </summary>
            <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-400 sm:text-sm">
              Until you spend, standard Bitcoin and Ethereum addresses only show a cryptographic hash
              of your public key. Signing your first outgoing transaction makes the raw public key
              permanently recoverable from the public chain.
            </p>
          </details>
          <details className="py-3.5">
            <summary className="cursor-pointer text-sm font-medium text-slate-200 hover:text-white">
              Is it safe to paste my address here?
            </summary>
            <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-400 sm:text-sm">
              Yes. Public addresses are already visible on Mempool.space and Etherscan. Never paste a
              private key or seed phrase — PostQScan blocks them automatically.
            </p>
          </details>
        </div>
      </section>
    </div>
  );
}
