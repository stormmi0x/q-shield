"use client";

import { useEffect, useState } from "react";
import { Download, ExternalLink, ShieldAlert } from "lucide-react";
import { chainsCsvUrl, fetchChains, type ResearchNetwork } from "@/lib/api";

const STATUS_BADGE: Record<string, string> = {
  production: "border-safe/40 bg-safe/15 text-safe",
  testnet: "border-cyan/40 bg-cyan/15 text-cyan",
  experimental: "border-violet/40 bg-violet/15 text-violet",
  proposed: "border-warn/40 bg-warn/15 text-warn",
  research: "border-sky-400/40 bg-sky-400/15 text-sky-300",
  planned: "border-line bg-white/5 text-slate-400",
};

export default function ChainsPage() {
  const [chains, setChains] = useState<ResearchNetwork[]>([]);
  const [activeSlug, setActiveSlug] = useState("bitcoin");
  const [compareSlugs, setCompareSlugs] = useState<string[]>([
    "bitcoin",
    "ethereum",
    "algorand",
    "near",
    "qrl",
  ]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchChains()
      .then((list) => {
        setChains(list);
        if (list.length) setActiveSlug(list[0].slug);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const current = chains.find((c) => c.slug === activeSlug) ?? chains[0] ?? null;
  const compared = chains.filter((c) => compareSlugs.includes(c.slug));

  const toggleCompare = (slug: string) => {
    setCompareSlugs((prev) =>
      prev.includes(slug)
        ? prev.length > 1
          ? prev.filter((x) => x !== slug)
          : prev
        : prev.length < 5
          ? [...prev, slug]
          : prev,
    );
  };

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-brand">8-Chain Readiness Research</p>
          <h1 className="text-3xl font-bold text-slate-100">
            8-Chain Post-Quantum Readiness & Comparison
          </h1>
          <p className="text-base text-slate-300">
            Layer-by-layer cryptographic assessments for Bitcoin, Ethereum, Algorand, Solana,
            Cardano, Polkadot, NEAR, and QRL — every claim linked to primary documentation.
          </p>
        </div>
        <a
          href={chainsCsvUrl(compareSlugs)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-brand/40 bg-brand/10 px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand/20"
        >
          <Download className="h-3.5 w-3.5" /> Export Selected CSV
        </a>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-cyan/30 bg-cyan/5 p-3.5 text-sm text-slate-300">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
        <span>
          <strong>No false &ldquo;quantum-safe&rdquo; labels:</strong> Each blockchain is evaluated
          across 5 separate layers. Proposals and research are never presented as mainnet deployments.
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          {error}
        </div>
      )}

      {loading && chains.length === 0 && !error && (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-card p-4 text-sm text-slate-200">
          <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span>Loading 8-chain research data…</span>
        </div>
      )}

      {/* Side-by-side comparison matrix (up to 5) */}
      {chains.length > 0 && (
        <div className="rounded-2xl border border-line bg-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-200">
              Side-by-Side Comparison ({compareSlugs.length}/5 selected)
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {chains.map((c) => {
                const on = compareSlugs.includes(c.slug);
                return (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => toggleCompare(c.slug)}
                    className={`rounded-lg border px-2.5 py-1 text-sm transition ${
                      on
                        ? "border-brand bg-brand/15 text-brand"
                        : "border-line bg-canvas text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {c.ticker}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile card list */}
          <div className="space-y-2.5 md:hidden">
            {compared.map((c) => (
              <button
                key={c.slug}
                type="button"
                onClick={() => setActiveSlug(c.slug)}
                className={`w-full space-y-1.5 rounded-xl border p-3.5 text-left ${
                  activeSlug === c.slug ? "border-brand bg-brand/10" : "border-line bg-canvas/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">
                    {c.name} <span className="font-mono text-slate-500">({c.ticker})</span>
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-xs capitalize ${
                      STATUS_BADGE[c.pq_maturity] ?? STATUS_BADGE.planned
                    }`}
                  >
                    {c.pq_maturity}
                  </span>
                </div>
                <div className="text-xs text-slate-300">{c.primary_tx_algorithm}</div>
                <div className="text-xs text-slate-400">Consensus: {c.primary_consensus_algorithm}</div>
                <div className="font-mono text-xs text-slate-300">
                  {c.primary_pubkey_bytes} B key / {c.primary_sig_bytes} B sig
                </div>
              </button>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-slate-400">
                <tr>
                  <th className="py-2 pr-4">Network</th>
                  <th className="py-2 pr-4">Primary Tx Signature</th>
                  <th className="py-2 pr-4">Consensus Crypto</th>
                  <th className="py-2 pr-4">Key / Sig Size</th>
                  <th className="py-2 pr-4">Highest PQ Stage</th>
                  <th className="py-2">Verified</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {compared.map((c) => (
                  <tr
                    key={c.slug}
                    onClick={() => setActiveSlug(c.slug)}
                    className={`cursor-pointer hover:bg-white/[0.03] ${
                      activeSlug === c.slug ? "bg-brand/5" : ""
                    }`}
                  >
                    <td className="py-2.5 pr-4 font-semibold text-cyan">
                      {c.name} <span className="font-mono text-slate-500">({c.ticker})</span>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-200">{c.primary_tx_algorithm}</td>
                    <td className="py-2.5 pr-4 text-slate-400">{c.primary_consensus_algorithm}</td>
                    <td className="py-2.5 pr-4 font-mono text-brand">
                      {c.primary_pubkey_bytes} B / {c.primary_sig_bytes} B
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-sm capitalize ${
                          STATUS_BADGE[c.pq_maturity] ?? STATUS_BADGE.planned
                        }`}
                      >
                        {c.pq_maturity}
                      </span>
                    </td>
                    <td className="py-2.5 font-mono text-slate-500">{c.verified_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Deep 5-layer inspector for selected network */}
      {current && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {chains.map((c) => (
              <button
                key={c.slug}
                type="button"
                onClick={() => setActiveSlug(c.slug)}
                className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                  current.slug === c.slug
                    ? "border-brand bg-brand/15 text-brand"
                    : "border-line bg-card text-slate-400 hover:text-slate-200"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-line bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-100">
                  {current.name} ({current.ticker}) — 5-Layer Breakdown
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  {current.consensus_family} · Launched {current.launch_year} · Verified{" "}
                  {current.verified_at}
                </p>
                <p className="mt-2 text-sm text-slate-300">{current.posture_summary}</p>
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              {current.layers.map((layer) => (
                <div
                  key={layer.layer_type}
                  className="rounded-xl border border-line bg-canvas/70 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-100">{layer.label}</div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-sm capitalize ${
                        STATUS_BADGE[layer.implementation_status] ?? STATUS_BADGE.planned
                      }`}
                    >
                      {layer.implementation_status}
                    </span>
                  </div>
                  <div className="font-mono text-sm text-cyan">{layer.algorithm}</div>
                  <p className="text-sm text-slate-300">{layer.details}</p>
                  <div className="flex items-center justify-between border-t border-line/60 pt-2 text-sm text-slate-500">
                    <span>Exposure: {layer.quantum_exposure.replaceAll("_", " ")}</span>
                    <a
                      href={layer.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-slate-400 hover:text-brand"
                    >
                      {layer.source_title} <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>

            {/* Milestones */}
            <div className="border-t border-line/70 pt-4 space-y-2">
              <div className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                Milestones & Proposals
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                {current.milestones.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-line/70 bg-canvas/50 p-3 text-sm space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-100">{m.title}</span>
                      <span className="font-mono text-sm text-slate-500">
                        {m.date ?? "Ongoing"}
                      </span>
                    </div>
                    <p className="text-slate-400">{m.summary}</p>
                    <a
                      href={m.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-brand hover:underline"
                    >
                      {m.source_title} <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
