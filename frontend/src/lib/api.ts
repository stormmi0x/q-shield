export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8002";

export type ExposureLevel =
  | "high_pubkey_exposed"
  | "hash_protected"
  | "smart_contract_dependent"
  | "empty_reused"
  | "empty_unused";

export interface Health {
  status: string;
  service: string;
  version: string;
  read_only_mode: boolean;
  timestamp_utc: string;
}

export interface SampleAddress {
  label: string;
  chain: "bitcoin" | "ethereum";
  address: string;
  why_interesting: string;
}

export interface AddressScanResult {
  chain: "bitcoin" | "ethereum";
  address: string;
  address_type: string;
  exposure_level: ExposureLevel;
  exposure_score: number;
  pubkey_exposed_on_chain: boolean;
  balance_native: number;
  balance_unit: "BTC" | "ETH";
  outgoing_tx_count: number;
  incoming_tx_count: number | null;
  is_contract: boolean;
  is_eip7702_delegated: boolean;
  data_source: string;
  checked_at_utc: string;
  summary: string;
  technical_evidence: string[];
  recommendations: string[];
  caveat: string;
}

export interface AlgorithmImpactPoint {
  algorithm_id: string;
  name: string;
  standard: string;
  pubkey_bytes: number;
  signature_bytes: number;
  tx_size_multiplier: number;
  effective_tps: number;
  block_size_mb: number;
}

export interface SimulationResult {
  chain: "bitcoin" | "ethereum" | "solana";
  chain_name: string;
  algorithm_id: string;
  algorithm_name: string;
  standard: string;
  hybrid_mode: boolean;
  compression_discount_pct: number;
  baseline_tx_bytes: number;
  projected_tx_bytes: number;
  tx_size_multiplier: number;
  baseline_block_size_mb: number;
  projected_block_size_mb: number;
  baseline_tps: number;
  projected_effective_tps: number;
  tps_retention_pct: number;
  daily_growth_baseline_gb: number;
  daily_growth_projected_gb: number;
  note: string;
  all_algorithms: AlgorithmImpactPoint[];
}

export interface LabAlgorithm {
  id: string;
  name: string;
  kind: "signature" | "kem";
  standard: string;
  is_post_quantum: boolean;
  public_key_bytes_spec: number;
  sig_or_ct_bytes_spec: number;
  note: string;
}

export interface LabSignResult {
  algorithm: string;
  public_key_bytes: number;
  signature_bytes: number;
  public_key_preview_hex: string;
  signature_preview_hex: string;
  verified: boolean;
  tamper_tested: boolean;
  keygen_ms: number;
  sign_ms: number;
  verify_ms: number;
  note: string;
}

export interface LabKemResult {
  algorithm: string;
  is_signature_scheme: false;
  public_key_bytes: number;
  ciphertext_bytes: number;
  shared_secret_bytes: number;
  public_key_preview_hex: string;
  ciphertext_preview_hex: string;
  shared_secret_preview_hex: string;
  secrets_match: boolean;
  keygen_ms: number;
  encapsulate_ms: number;
  decapsulate_ms: number;
  note: string;
}

export interface LabBenchmarkRow {
  algorithm: string;
  name: string;
  kind: "signature" | "kem";
  is_post_quantum: boolean;
  iterations: number;
  avg_keygen_ms: number;
  avg_op1_ms: number;
  avg_op2_ms: number;
  public_key_bytes: number;
  sig_or_ct_bytes: number;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    cache: "no-store",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (!res.ok) {
    let msg = `API error (${res.status})`;
    try {
      const b = await res.json();
      if (typeof b.detail === "string") msg = b.detail;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export const fetchHealth = () => req<Health>("/api/v1/health");
export const fetchSamples = () => req<SampleAddress[]>("/api/v1/scanner/samples");
export const scanAddress = (
  address: string,
  chain: "auto" | "bitcoin" | "ethereum" = "auto",
  signal?: AbortSignal,
) =>
  req<AddressScanResult>("/api/v1/scanner/analyze", {
    method: "POST",
    body: JSON.stringify({ address, chain }),
    signal,
  });

export const runSimulation = (params: {
  chain: "bitcoin" | "ethereum" | "solana";
  algorithm: string;
  hybrid_mode: boolean;
  compression_discount_pct: number;
}) =>
  req<SimulationResult>("/api/v1/simulator/run", {
    method: "POST",
    body: JSON.stringify(params),
  });

export const fetchLabAlgorithms = () => req<LabAlgorithm[]>("/api/v1/lab/algorithms");
export const runLabSign = (algorithm: string, message: string, tamper_message: boolean) =>
  req<LabSignResult>("/api/v1/lab/sign", {
    method: "POST",
    body: JSON.stringify({ algorithm, message, tamper_message }),
  });
export const runLabKem = (algorithm: string) =>
  req<LabKemResult>("/api/v1/lab/kem", {
    method: "POST",
    body: JSON.stringify({ algorithm }),
  });
export const runLabBenchmark = (algorithms: string[], iterations: number) =>
  req<{ results: LabBenchmarkRow[] }>("/api/v1/lab/benchmark", {
    method: "POST",
    body: JSON.stringify({ algorithms, iterations }),
  });

export async function downloadReport(
  format: "pdf" | "csv",
  payload: { scan?: AddressScanResult; simulation?: SimulationResult },
) {
  const res = await fetch(`${API_URL}/api/v1/reports/${format}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Export failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `q-shield-report.${format}`;
  a.click();
  URL.revokeObjectURL(url);
}
