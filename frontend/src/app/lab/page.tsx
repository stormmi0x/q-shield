"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, KeyRound, Play, ShieldCheck, XCircle } from "lucide-react";
import {
  fetchLabAlgorithms,
  runLabBenchmark,
  runLabKem,
  runLabSign,
  type LabAlgorithm,
  type LabBenchmarkRow,
  type LabKemResult,
  type LabSignResult,
} from "@/lib/api";
import { MetricBarChart } from "@/components/charts/bar-chart";

export default function LabPage() {
  const [algos, setAlgos] = useState<LabAlgorithm[]>([]);
  const [sigAlgo, setSigAlgo] = useState("ml-dsa-44");
  const [msg, setMsg] = useState("PostQScan disposable educational test");
  const [tamper, setTamper] = useState(false);
  const [sigRes, setSigRes] = useState<LabSignResult | null>(null);
  const [kemAlgo, setKemAlgo] = useState("ml-kem-768");
  const [kemRes, setKemRes] = useState<LabKemResult | null>(null);
  const [bench, setBench] = useState<LabBenchmarkRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingAlgos, setLoadingAlgos] = useState(true);

  useEffect(() => {
    fetchLabAlgorithms()
      .then(setAlgos)
      .catch((e: Error) => setError(e.message || "Could not load algorithms"))
      .finally(() => setLoadingAlgos(false));
  }, []);

  const sigs = algos.filter((a) => a.kind === "signature");
  const kems = algos.filter((a) => a.kind === "kem");

  const doSign = async () => {
    setBusy("sign");
    setError(null);
    try {
      setSigRes(await runLabSign(sigAlgo, msg, tamper));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  };

  const doKem = async () => {
    setBusy("kem");
    setError(null);
    try {
      setKemRes(await runLabKem(kemAlgo));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  };

  const doBench = async () => {
    setBusy("bench");
    setError(null);
    try {
      const r = await runLabBenchmark(
        ["ed25519", "ecdsa-secp256k1", "ml-dsa-44", "ml-dsa-65", "ml-dsa-87", "ml-kem-768"],
        5,
      );
      setBench(r.results);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-100">Live Post-Quantum Cryptography Lab</h1>
        <p className="mt-1 text-base text-slate-300">
          Execute real NIST FIPS 204 (ML-DSA) signatures and FIPS 203 (ML-KEM) key encapsulation
          alongside classical Bitcoin/Solana curves using disposable in-memory educational keys.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-brand/30 bg-brand/5 p-3.5 text-sm text-slate-300">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <span>
          <strong>Disposable test keys only:</strong> Generated in RAM per click and discarded. Never
          interacts with real wallets or live blockchains.
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-line bg-card p-5">
          <h2 className="text-base font-semibold text-slate-100">
            1. Digital Signatures (ML-DSA vs Classical)
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {loadingAlgos && sigs.length === 0 && (
              <div className="col-span-2 text-sm text-slate-400">Loading algorithms…</div>
            )}
            {sigs.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setSigAlgo(a.id)}
                className={`rounded-lg border p-2.5 text-left text-sm ${
                  sigAlgo === a.id
                    ? "border-brand bg-brand/15 text-slate-100"
                    : "border-line bg-canvas text-slate-400"
                }`}
              >
                <div className="font-semibold">{a.name}</div>
                <div className="text-sm text-slate-500">{a.standard}</div>
              </button>
            ))}
          </div>
          <input
            type="text"
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-base text-slate-100"
          />
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" checked={tamper} onChange={(e) => setTamper(e.target.checked)} />
            Simulate tampered message (should fail verify)
          </label>
          <button
            type="button"
            onClick={doSign}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-[#4f46e5]"
          >
            <Play className="h-3.5 w-3.5" />{" "}
            {busy === "sign" ? "Running..." : "Keygen + Sign + Verify"}
          </button>

          {sigRes && (
            <div className="space-y-2 rounded-xl border border-line bg-canvas p-3.5 text-sm">
              <div className="flex items-center gap-2 font-semibold">
                {sigRes.verified ? (
                  <span className="inline-flex items-center gap-1 text-safe">
                    <CheckCircle2 className="h-4 w-4" /> Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-danger">
                    <XCircle className="h-4 w-4" /> Rejected (Tampered)
                  </span>
                )}
              </div>
              <div className="font-mono text-slate-300">
                Pubkey: {sigRes.public_key_bytes} B · Signature: {sigRes.signature_bytes} B
              </div>
              <div className="font-mono text-slate-400">
                Keygen {sigRes.keygen_ms} ms · Sign {sigRes.sign_ms} ms · Verify {sigRes.verify_ms}{" "}
                ms
              </div>
              <div className="truncate font-mono text-sm text-slate-500">
                Sig preview: {sigRes.signature_preview_hex}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4 rounded-2xl border border-line bg-card p-5">
          <h2 className="text-base font-semibold text-slate-100">
            2. Key Encapsulation (ML-KEM — FIPS 203)
          </h2>
          <div className="flex items-start gap-2 rounded-lg border border-warn/40 bg-warn/10 p-2.5 text-sm text-warn">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              ML-KEM establishes a shared secret for encrypted channels. It is <strong>NOT</strong> a
              digital signature scheme.
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {loadingAlgos && kems.length === 0 && (
              <div className="col-span-2 text-sm text-slate-400">Loading algorithms…</div>
            )}
            {kems.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setKemAlgo(a.id)}
                className={`rounded-lg border p-2.5 text-left text-sm ${
                  kemAlgo === a.id
                    ? "border-cyan bg-cyan/15 text-slate-100"
                    : "border-line bg-canvas text-slate-400"
                }`}
              >
                <div className="font-semibold">{a.name}</div>
                <div className="text-sm text-slate-500">
                  {a.public_key_bytes_spec} B pk · {a.sig_or_ct_bytes_spec} B ct
                </div>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={doKem}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan px-4 py-2 text-sm font-semibold text-canvas hover:bg-cyan/80"
          >
            <KeyRound className="h-3.5 w-3.5" />{" "}
            {busy === "kem" ? "Running..." : "Keygen + Encapsulate + Decapsulate"}
          </button>

          {kemRes && (
            <div className="space-y-2 rounded-xl border border-line bg-canvas p-3.5 text-sm">
              <div
                className={`inline-flex items-center gap-1 font-semibold ${
                  kemRes.secrets_match ? "text-safe" : "text-danger"
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />{" "}
                {kemRes.secrets_match ? "Identical 32-byte Shared Secret Derived" : "Mismatch"}
              </div>
              <div className="font-mono text-slate-300">
                Pubkey: {kemRes.public_key_bytes} B · Ciphertext: {kemRes.ciphertext_bytes} B
              </div>
              <div className="font-mono text-slate-400">
                Keygen {kemRes.keygen_ms} ms · Encap {kemRes.encapsulate_ms} ms · Decap{" "}
                {kemRes.decapsulate_ms} ms
              </div>
              <div className="truncate font-mono text-sm text-slate-500">
                Shared secret: {kemRes.shared_secret_preview_hex}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              3. Live Size & Speed Benchmark (Classical vs NIST PQC)
            </h2>
            <p className="text-sm text-slate-400">
              Runs 5 fresh iterations per algorithm live on this machine.
            </p>
          </div>
          <button
            type="button"
            onClick={doBench}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-brand bg-brand/15 px-4 py-2 text-sm font-semibold text-brand hover:bg-brand/25"
          >
            <Play className="h-3.5 w-3.5" />{" "}
            {busy === "bench" ? "Benchmarking..." : "Run Live Benchmark"}
          </button>
        </div>

        {bench && (
          <div className="grid gap-4 lg:grid-cols-2">
            <MetricBarChart
              data={bench.map((r) => ({ name: r.name, value: r.sig_or_ct_bytes }))}
              unit="bytes"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Algorithm</th>
                    <th className="py-2 pr-3">Pubkey</th>
                    <th className="py-2 pr-3">Sig/CT</th>
                    <th className="py-2 pr-3">Keygen</th>
                    <th className="py-2">Sign/Enc</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 font-mono">
                  {bench.map((r) => (
                    <tr key={r.algorithm}>
                      <td className="py-2 pr-3 font-sans text-slate-100">{r.name}</td>
                      <td className="py-2 pr-3">{r.public_key_bytes} B</td>
                      <td className="py-2 pr-3 text-brand">{r.sig_or_ct_bytes} B</td>
                      <td className="py-2 pr-3">{r.avg_keygen_ms} ms</td>
                      <td className="py-2">{r.avg_op1_ms} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
