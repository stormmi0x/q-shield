"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Code2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  History,
  KeyRound,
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

const RECENT_STORAGE_KEY = "postqscan_recent_v1";

interface RecentScanItem {
  address: string;
  chain: "bitcoin" | "ethereum";
  address_type: string;
  exposure_level: ExposureLevel;
  exposure_score: number;
  scanned_at: string;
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
    badge: string;
    bar: string;
    verdictBg: string;
    borderLeft: string;
    scoreColor: string;
  }
> = {
  high_pubkey_exposed: {
    label: "PUBLIC KEY EXPOSED ON-CHAIN",
    shortLabel: "Exposed",
    plainVerdict:
      "This address's raw secp256k1 public key is already visible on the public blockchain. Today's quantum computers cannot break it yet, but exposed keys are the primary target once fault-tolerant quantum hardware arrives.",
    badge: "border-danger/40 bg-danger/15 text-danger",
    bar: "bg-danger",
    verdictBg: "border-danger/35 bg-danger/10",
    borderLeft: "border-l-danger",
    scoreColor: "text-danger",
  },
  hash_protected: {
    label: "HASH-PROTECTED UNTIL SPEND",
    shortLabel: "Protected",
    plainVerdict:
      "Good news for long-term storage: the raw public key has NOT been revealed on-chain yet — only a cryptographic hash is visible. Keep it receive-only until you're ready to move funds.",
    badge: "border-safe/40 bg-safe/15 text-safe",
    bar: "bg-safe",
    verdictBg: "border-safe/35 bg-safe/10",
    borderLeft: "border-l-safe",
    scoreColor: "text-safe",
  },
  smart_contract_dependent: {
    label: "SMART CONTRACT AUDIT",
    shortLabel: "Contract",
    plainVerdict:
      "This address is a smart contract, not a normal single-key wallet. Its quantum safety depends on the contract's bytecode (such as ecrecover or pairing precompiles) and who controls its admin or multisig signer keys.",
    badge: "border-cyan/40 bg-cyan/15 text-cyan",
    bar: "bg-cyan",
    verdictBg: "border-cyan/35 bg-cyan/10",
    borderLeft: "border-l-cyan",
    scoreColor: "text-cyan",
  },
  empty_reused: {
    label: "EMPTY — OLD KEY EXPOSED",
    shortLabel: "Empty reused",
    plainVerdict:
      "This address currently holds 0 native balance, so no native funds sit here right now — but its raw public key was revealed earlier. Avoid sending new funds back to it.",
    badge: "border-warn/40 bg-warn/15 text-warn",
    bar: "bg-warn",
    verdictBg: "border-warn/35 bg-warn/10",
    borderLeft: "border-l-warn",
    scoreColor: "text-warn",
  },
  empty_unused: {
    label: "FRESH & UNUSED ADDRESS",
    shortLabel: "Unused",
    plainVerdict:
      "This address has no transaction history yet and no exposed public key. Follow best practice by never reusing an address after spending from it.",
    badge: "border-slate-500 bg-white/5 text-slate-200",
    bar: "bg-slate-400",
    verdictBg: "border-line bg-canvas/80",
    borderLeft: "border-l-slate-400",
    scoreColor: "text-slate-200",
  },
};

const MARK_STYLES: Record<CheckMark, string> = {
  ok: "border-safe/40 bg-safe/15 text-safe",
  warn: "border-warn/40 bg-warn/15 text-warn",
  bad: "border-danger/40 bg-danger/15 text-danger",
};

function explorerUrl(chain: "bitcoin" | "ethereum", address: string): string {
  return chain === "bitcoin"
    ? `https://mempool.space/address/${encodeURIComponent(address)}`
    : `https://etherscan.io/address/${encodeURIComponent(address)}`;
}

function buildChecks(r: AddressScanResult): CheckRow[] {
  const rows: CheckRow[] = [
    {
      name: "Public key visibility",
      mark: r.pubkey_exposed_on_chain ? "bad" : "ok",
      markLabel: r.pubkey_exposed_on_chain ? "Exposed" : "OK",
      detail: r.pubkey_exposed_on_chain
        ? "Raw secp256k1 public key is recoverable or directly embedded on-chain."
        : "No raw public key observed on-chain; shielded behind a hash or contract.",
    },
    {
      name: "Address & checksum",
      mark: r.checksum_status === "invalid_checksum" ? "bad" : "ok",
      markLabel: r.checksum_status === "invalid_checksum" ? "Risk" : "OK",
      detail: `${r.address_type} · ${r.checksum_status.replaceAll("_", " ")}`,
    },
    {
      name: r.chain === "bitcoin" ? "Spent outputs" : "Outgoing transactions",
      mark: r.outgoing_tx_count > 0 ? (r.pubkey_exposed_on_chain ? "bad" : "warn") : "ok",
      markLabel: r.outgoing_tx_count > 0 ? (r.pubkey_exposed_on_chain ? "Exposed" : "Check") : "OK",
      detail:
        r.outgoing_tx_count > 0
          ? `${r.outgoing_tx_count.toLocaleString()} outgoing spends / signed txs seen on-chain.`
          : "0 outgoing transactions observed.",
    },
    {
      name: "Mempool / pending spends",
      mark: r.mempool_outgoing_count > 0 ? "bad" : "ok",
      markLabel: r.mempool_outgoing_count > 0 ? "Exposed" : "OK",
      detail:
        r.mempool_outgoing_count > 0
          ? `${r.mempool_outgoing_count} unconfirmed spend(s) currently broadcasting key material.`
          : "No unconfirmed outgoing spends in mempool.",
    },
  ];

  if (r.contract_audit) {
    const preCount = r.contract_audit.classical_precompiles.length;
    rows.push({
      name: "EVM bytecode precompiles",
      mark: preCount > 0 ? "warn" : "ok",
      markLabel: preCount > 0 ? "Check" : "OK",
      detail:
        preCount > 0
          ? `${preCount} classical precompile call(s) detected (${r.contract_audit.classical_precompiles
              .map((p) => p.address_hex)
              .join(", ")}).`
          : `Audited ${r.contract_audit.bytecode_bytes.toLocaleString()} bytes — no direct ecrecover/BN254/KZG calls.`,
    });

    const exposedOwners = r.contract_audit.safe_owners.filter((o) => o.pubkey_exposed).length;
    rows.push({
      name: "Delegation / Proxy / Safe",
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
          ? `Gnosis Safe with ${exposedOwners}/${r.contract_audit.safe_owners.length} exposed signer owner(s).`
          : r.contract_audit.eip7702_delegate_target
            ? `EIP-7702 delegates to ${r.contract_audit.eip7702_delegate_target.slice(0, 12)}…`
            : r.contract_audit.eip1967_implementation
              ? `EIP-1967 proxy pointing to ${r.contract_audit.eip1967_implementation.slice(0, 12)}…`
              : "Direct contract bytecode (no EIP-7702 or EIP-1967 delegation detected).",
    });
  }

  return rows;
}

export default function ScannerPage() {
  const [address, setAddress] = useState("");
  const [chain, setChain] = useState<"auto" | "bitcoin" | "ethereum">("auto");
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
      /* ignore private-mode storage errors */
    }
    const urlAddr = new URLSearchParams(window.location.search).get("address");
    if (urlAddr && urlAddr.trim()) {
      setAddress(urlAddr.trim());
      run(urlAddr.trim(), "auto");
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
      scanned_at: new Date().toISOString(),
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
        setChain("auto");
        inputRef.current?.focus();
      }
    } catch {
      inputRef.current?.focus();
    }
  };

  const checks = result ? buildChecks(result) : [];

  return (
    <div className="w-full space-y-6 sm:space-y-8">
      {/* Hero Grid: Scanner on Left + Example Report Preview on Right (like RobinShield) */}
      <section className="grid items-start gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-4 lg:col-span-7">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand/10 px-3.5 py-1 text-xs font-semibold text-brand sm:text-sm">
            <Radar className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>Post-Quantum Wallet &amp; Contract Scanner · Bitcoin &amp; Ethereum</span>
          </div>

          <h1 className="text-2xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
            Check if a wallet is exposed before quantum computers arrive.
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Paste any public <strong className="text-white">Bitcoin</strong> or{" "}
            <strong className="text-white">Ethereum</strong> address. PostQScan reads live mainnet
            data to verify whether its raw <code className="font-mono text-cyan">secp256k1</code>{" "}
            public key is already exposed on-chain or safely hidden behind a cryptographic hash.
          </p>

          {/* Main Scan Bar */}
          <div className="w-full rounded-2xl border border-line bg-card p-3.5 shadow-xl sm:p-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run();
              }}
              className="flex flex-col gap-2.5 sm:flex-row sm:gap-2.5"
            >
              <select
                aria-label="Blockchain"
                value={chain}
                onChange={(e) => setChain(e.target.value as "auto" | "bitcoin" | "ethereum")}
                className="h-12 rounded-xl border border-line bg-canvas px-3 text-base text-slate-100 focus:border-brand focus:outline-none sm:w-36"
              >
                <option value="auto">Auto-detect</option>
                <option value="bitcoin">Bitcoin</option>
                <option value="ethereum">Ethereum</option>
              </select>

              <div className="relative flex flex-1 items-center">
                <Search className="pointer-events-none absolute left-3.5 h-5 w-5 text-slate-400" />
                <input
                  ref={inputRef}
                  type="text"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    setChain("auto");
                  }}
                  placeholder="Bitcoin (1..., bc1...) or Ethereum (0x...)"
                  className="h-12 w-full rounded-xl border border-line bg-canvas pl-11 pr-20 font-mono text-base text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-brand focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handlePaste}
                  className="absolute right-2 inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-brand hover:text-brand"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" /> Paste
                </button>
              </div>

              <button
                type="submit"
                disabled={loading || !address.trim()}
                className="h-12 w-full rounded-xl border border-brand bg-brand px-6 text-base font-bold text-canvas transition hover:bg-violet disabled:opacity-50 sm:w-auto"
              >
                {loading ? "Scanning…" : "Scan Address"}
              </button>
            </form>

            {/* Trust Assurances (RobinShield-inspired) */}
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-300 sm:text-sm">
              <li className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-brand" /> No wallet connect
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-brand" /> 100% read-only mainnet data
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-brand" /> Private keys &amp; seeds blocked
              </li>
            </ul>
          </div>

          {/* Live Sample Addresses */}
          {samples.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Sparkles className="h-4 w-4 text-brand" /> Try a real mainnet example:
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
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
                      result?.address.toLowerCase() === s.address.toLowerCase() ||
                      scanningTarget?.toLowerCase() === s.address.toLowerCase()
                        ? "border-brand bg-brand/15"
                        : "border-line bg-card/85 hover:border-brand/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{s.label}</span>
                      <span className="shrink-0 rounded-md bg-brand/15 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-brand">
                        {s.chain}
                      </span>
                    </div>
                    <div className="mt-1 truncate font-mono text-xs text-cyan">{s.address}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Example Report Preview Card (Desktop Hero Right Column, hidden on small phones if a real scan is open) */}
        <figure
          className={`overflow-hidden rounded-2xl border border-line bg-card shadow-xl lg:col-span-5 ${
            result || loading ? "hidden lg:block" : "block"
          }`}
        >
          <div className="flex items-center justify-between border-b border-line bg-canvas/70 px-4 py-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Example Report
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
              <span className="h-2 w-2 rounded-full bg-safe" /> Live mainnet format
            </span>
          </div>
          <div className="space-y-3.5 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-white">Bitcoin Genesis (P2PK)</div>
                <div className="mt-0.5 truncate font-mono text-xs text-cyan">
                  1A1zP1eP…DivfNa
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-2xl font-bold leading-none text-danger">
                  95<span className="text-xs text-slate-400">/100</span>
                </div>
                <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-canvas">
                  <div className="h-full w-[95%] bg-danger" />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-danger">
                <span className="h-2 w-2 rounded-full bg-danger" /> Public Key Exposed
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">
                Block #0 coinbase exposed a raw 65-byte secp256k1 public key permanently on-chain.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-line bg-canvas/70 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-300">Public Key</span>
                  <span className="rounded border border-danger/40 bg-danger/15 px-1.5 py-0.5 text-[10px] font-bold text-danger">
                    Exposed
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">65-byte P2PK script</div>
              </div>
              <div className="rounded-lg border border-line bg-canvas/70 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-300">Checksum</span>
                  <span className="rounded border border-safe/40 bg-safe/15 px-1.5 py-0.5 text-[10px] font-bold text-safe">
                    OK
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">Valid Base58Check</div>
              </div>
              <div className="rounded-lg border border-line bg-canvas/70 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-300">EVM Audit</span>
                  <span className="rounded border border-cyan/40 bg-cyan/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan">
                    ETH
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">ecrecover &amp; EIP-7702</div>
              </div>
              <div className="rounded-lg border border-line bg-canvas/70 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-300">Reports</span>
                  <span className="rounded border border-brand/40 bg-brand/15 px-1.5 py-0.5 text-[10px] font-bold text-brand">
                    PDF/CSV
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">Server-verified export</div>
              </div>
            </div>
          </div>
          <figcaption className="border-t border-line bg-canvas/50 px-4 py-2 text-[11px] text-slate-400">
            Illustration only. Click any example or paste an address to run a live scan.
          </figcaption>
        </figure>
      </section>

      {/* Loading State */}
      {loading && scanningTarget && (
        <div className="flex items-center gap-3 rounded-2xl border border-brand/50 bg-card p-4 text-sm text-slate-100 shadow-lg sm:p-5 sm:text-base">
          <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <div className="min-w-0">
            <div className="font-semibold text-white">Inspecting live mainnet data…</div>
            <div className="truncate font-mono text-xs text-cyan sm:text-sm">{scanningTarget}</div>
          </div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger sm:p-5 sm:text-base">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {/* Live Scan Result Card */}
      {result && (
        <article
          ref={resultRef}
          className="w-full overflow-hidden rounded-2xl border border-line bg-card shadow-2xl"
        >
          {/* Card Header */}
          <div className="flex flex-col gap-4 border-b border-line p-4 sm:flex-row sm:items-start sm:justify-between sm:p-6">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold tracking-wide sm:text-sm ${
                    LEVEL_UI[result.exposure_level].badge
                  }`}
                >
                  {LEVEL_UI[result.exposure_level].label}
                </span>
                <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-xs uppercase text-slate-200">
                  {result.chain}
                </span>
                <span className="text-xs font-medium text-slate-300 sm:text-sm">
                  {result.address_type}
                </span>
              </div>

              <div className="break-all font-mono text-xs font-semibold text-white sm:text-base">
                {result.address}
              </div>

              {/* Copy Address + Explorer Link (RobinShield-style) */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(result.address);
                    setCopiedAddr(true);
                    setTimeout(() => setCopiedAddr(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-brand hover:text-brand"
                >
                  <Copy className="h-3.5 w-3.5" /> {copiedAddr ? "Copied" : "Copy address"}
                </button>
                <a
                  href={explorerUrl(result.chain, result.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-cyan hover:border-cyan"
                >
                  View on {result.chain === "bitcoin" ? "Mempool" : "Etherscan"}{" "}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            <div className="flex flex-col items-start gap-2.5 sm:items-end">
              <div className="flex items-baseline gap-2 sm:block sm:text-right">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Quantum Exposure Score
                </span>
                <div
                  className={`font-mono text-3xl font-bold sm:text-4xl ${
                    LEVEL_UI[result.exposure_level].scoreColor
                  }`}
                >
                  {result.exposure_score}
                  <span className="text-sm text-slate-400 sm:text-base">/100</span>
                </div>
                <p className="hidden text-[11px] text-slate-400 sm:block">
                  Higher = more key exposure. Not a scam score.
                </p>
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
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-brand/40 bg-brand/15 px-3 py-2 text-xs font-medium text-brand hover:bg-brand/25 sm:flex-initial sm:text-sm"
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

          {/* Color-Tinted Plain-English Verdict Banner */}
          <div className={`border-b border-line p-4 sm:px-6 sm:py-5 ${LEVEL_UI[result.exposure_level].verdictBg}`}>
            <div className="mb-2 h-2 w-full overflow-hidden rounded-full bg-canvas/80">
              <div
                className={`h-full transition-all duration-500 ${LEVEL_UI[result.exposure_level].bar}`}
                style={{ width: `${result.exposure_score}%` }}
              />
            </div>
            <div className="text-xs font-bold uppercase tracking-wider text-white/90">
              What This Means In Plain English
            </div>
            <p className="mt-1 text-sm leading-relaxed text-slate-100 sm:text-base">
              {LEVEL_UI[result.exposure_level].plainVerdict}
            </p>
            <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">{result.summary}</p>
          </div>

          <div className="space-y-5 p-4 sm:p-6">
            {/* Telemetry Cards */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
              <div className="rounded-xl border border-line bg-canvas/75 p-3 sm:p-4">
                <div className="text-xs text-slate-400 sm:text-sm">Public Key</div>
                <div className="mt-1 flex items-center gap-1 text-sm font-semibold sm:text-base">
                  {result.pubkey_exposed_on_chain ? (
                    <span className="inline-flex items-center gap-1 text-danger">
                      <ShieldAlert className="h-4 w-4 shrink-0" /> Exposed
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-safe">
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
                <div className="text-xs text-slate-400 sm:text-sm">Live Source</div>
                <div className="mt-1 truncate text-xs font-medium text-slate-100 sm:text-sm">
                  {result.data_source}
                </div>
              </div>
            </div>

            {/* RobinShield-Style Structured Checks Grid */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                  Quantum Exposure Checks
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="rounded border border-safe/40 bg-safe/15 px-1.5 py-0.5 text-[10px] font-bold text-safe">
                      OK
                    </span>{" "}
                    protected
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="rounded border border-warn/40 bg-warn/15 px-1.5 py-0.5 text-[10px] font-bold text-warn">
                      Check
                    </span>{" "}
                    review setup
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="rounded border border-danger/40 bg-danger/15 px-1.5 py-0.5 text-[10px] font-bold text-danger">
                      Exposed
                    </span>{" "}
                    raw key visible
                  </span>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {checks.map((c) => (
                  <div
                    key={c.name}
                    className="rounded-xl border border-line bg-canvas/65 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{c.name}</span>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-[11px] font-bold ${MARK_STYLES[c.mark]}`}
                      >
                        {c.markLabel}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{c.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* EVM Bytecode Audit Panel */}
            {result.contract_audit && (
              <div className="space-y-3 rounded-xl border border-cyan/30 bg-cyan/5 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan sm:text-sm">
                    <Code2 className="h-4 w-4" /> Smart Contract Bytecode Audit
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
                    <div className="text-xs text-safe sm:text-sm">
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
                                : "bg-safe/15 text-safe"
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
                  Recommended Hardening Actions
                </h2>
                <ul className="space-y-1.5 text-xs text-slate-200 sm:text-sm">
                  {result.recommendations.map((r) => (
                    <li key={r} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-safe" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Expandable Raw Technical JSON (RobinShield-inspired) */}
            <details className="rounded-xl border border-line bg-canvas/50 px-4 py-3">
              <summary className="cursor-pointer text-xs font-semibold text-brand sm:text-sm">
                Technical details (raw API evidence)
              </summary>
              <pre className="mt-3 max-h-72 overflow-auto rounded-lg border border-line bg-canvas p-3 font-mono text-xs text-slate-300">
                {JSON.stringify(result, null, 2)}
              </pre>
            </details>

            {/* Card Footer */}
            <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-400">{result.caveat}</p>
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setAddress("");
                  window.history.replaceState(null, "", window.location.pathname);
                  inputRef.current?.focus();
                }}
                className="shrink-0 rounded-lg border border-line bg-canvas px-4 py-2 text-xs font-semibold text-slate-200 hover:border-brand hover:text-brand"
              >
                Scan another address
              </button>
            </div>
          </div>
        </article>
      )}

      {/* Recently Scanned (Browser-local history, RobinShield-inspired) */}
      {recent.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              <History className="h-4 w-4 text-brand" /> Recently scanned on this device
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
              className="text-xs text-slate-400 hover:text-slate-200"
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
                    setChain("auto");
                    run(item.address, "auto");
                  }}
                  className={`flex flex-col gap-1 rounded-xl border border-line border-l-4 ${ui.borderLeft} bg-card/85 p-3 text-left transition hover:bg-card`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-white">
                      {item.address_type}
                    </span>
                    <span className={`font-mono text-sm font-bold ${ui.scoreColor}`}>
                      {item.exposure_score}/100
                    </span>
                  </div>
                  <div className="truncate font-mono text-xs text-cyan">{item.address}</div>
                  <div className={`text-[11px] font-semibold ${ui.scoreColor}`}>
                    {ui.shortLabel} · {item.chain.toUpperCase()}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* What Every Scan Covers (RobinShield-style 4-card coverage grid) */}
      <section className="space-y-3 border-t border-line pt-6">
        <h2 className="text-lg font-bold text-white sm:text-xl">What every scan covers</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5 rounded-2xl border border-line bg-card/85 p-4">
            <KeyRound className="h-5 w-5 text-brand" />
            <h3 className="text-sm font-bold text-white">Public-key exposure</h3>
            <p className="text-xs leading-relaxed text-slate-300">
              Checks Bitcoin P2PK, Taproot (<code className="text-cyan">bc1p</code>), address reuse,
              mempool spends, and Ethereum EOA nonces.
            </p>
          </div>
          <div className="space-y-1.5 rounded-2xl border border-line bg-card/85 p-4">
            <Code2 className="h-5 w-5 text-cyan" />
            <h3 className="text-sm font-bold text-white">EVM bytecode &amp; EIP-7702</h3>
            <p className="text-xs leading-relaxed text-slate-300">
              Decodes EIP-7702 delegates, EIP-1967 proxies, Gnosis Safe owners, and scans bytecode
              for <code className="text-cyan">ecrecover</code>, BN254, and KZG.
            </p>
          </div>
          <div className="space-y-1.5 rounded-2xl border border-line bg-card/85 p-4">
            <Cpu className="h-5 w-5 text-brand" />
            <h3 className="text-sm font-bold text-white">Real NIST PQC Lab</h3>
            <p className="text-xs leading-relaxed text-slate-300">
              Run real NIST FIPS 204 (<code className="text-cyan">ML-DSA</code>) &amp; FIPS 203 (
              <code className="text-cyan">ML-KEM</code>) cryptography and model L1 throughput impact.
            </p>
          </div>
          <div className="space-y-1.5 rounded-2xl border border-line bg-card/85 p-4">
            <ShieldCheck className="h-5 w-5 text-safe" />
            <h3 className="text-sm font-bold text-white">100% read-only</h3>
            <p className="text-xs leading-relaxed text-slate-300">
              Never connects a wallet, never broadcasts transactions, and automatically rejects
              private keys or seed phrases.
            </p>
          </div>
        </div>
      </section>

      {/* Quick Beginner FAQ Accordion (RobinShield-inspired) */}
      <section className="space-y-3 border-t border-line pt-6">
        <h2 className="text-lg font-bold text-white sm:text-xl">Common questions</h2>
        <div className="grid gap-2.5 lg:grid-cols-2">
          <details className="rounded-xl border border-line bg-card/85 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-white">
              Can quantum computers steal my crypto today?
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
              No. Today&apos;s quantum hardware is far too small to break 256-bit elliptic curves
              (<code className="text-cyan">secp256k1</code>). PostQScan measures long-term exposure
              so holders and developers can avoid exposing public keys unnecessarily and plan
              post-quantum upgrades early.
            </p>
          </details>
          <details className="rounded-xl border border-line bg-card/85 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-white">
              Why does sending 1 transaction expose my public key?
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
              Before you spend, Bitcoin (<code className="text-cyan">1...</code> /{" "}
              <code className="text-cyan">bc1q...</code>) and Ethereum addresses only reveal a hash
              of your public key. The moment you sign an outgoing transaction, your signature allows
              anyone on Earth to recover your raw public key permanently from the blockchain.
            </p>
          </details>
          <details className="rounded-xl border border-line bg-card/85 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-white">
              Is it safe to paste my public address here?
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
              Yes. Public wallet addresses are already visible on block explorers like Mempool.space
              and Etherscan. PostQScan never asks to connect a wallet, and it actively blocks private
              keys and 12/24-word seed phrases if pasted by mistake.
            </p>
          </details>
          <details className="rounded-xl border border-line bg-card/85 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-white">
              What does the 0–100 Exposure Score mean?
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
              It measures observed on-chain public-key exposure to Shor&apos;s algorithm (higher =
              more exposed key material or classical cryptography). It is{" "}
              <strong className="text-white">not</strong> a scam score and does not predict when
              cryptographically relevant quantum computers will arrive.
            </p>
          </details>
        </div>
      </section>
    </div>
  );
}
