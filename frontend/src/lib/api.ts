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

export interface PrecompileFinding {
  address_hex: string;
  name: string;
  quantum_note: string;
}

export interface SafeOwner {
  address: string;
  nonce: number;
  pubkey_exposed: boolean;
}

export interface ContractAudit {
  bytecode_bytes: number;
  eip7702_delegate_target: string | null;
  eip1967_implementation: string | null;
  classical_precompiles: PrecompileFinding[];
  safe_owners: SafeOwner[];
}

export interface AddressScanResult {
  chain: "bitcoin" | "ethereum";
  address: string;
  address_type: string;
  checksum_status: string;
  exposure_level: ExposureLevel;
  exposure_score: number;
  pubkey_exposed_on_chain: boolean;
  balance_native: number;
  balance_unit: "BTC" | "ETH";
  outgoing_tx_count: number;
  mempool_outgoing_count: number;
  incoming_tx_count: number | null;
  is_contract: boolean;
  is_eip7702_delegated: boolean;
  contract_audit: ContractAudit | null;
  cache_hit: boolean;
  data_source: string;
  checked_at_utc: string;
  summary: string;
  technical_evidence: string[];
  recommendations: string[];
  caveat: string;
}

export interface BatchItemResult {
  input_address: string;
  ok: boolean;
  error: string | null;
  result: AddressScanResult | null;
}

export interface BatchScanSummary {
  total_requested: number;
  succeeded: number;
  failed: number;
  exposed_count: number;
  hash_protected_count: number;
  contract_count: number;
  btc_exposed: number;
  btc_hash_protected: number;
  eth_exposed: number;
  eth_hash_protected: number;
  eth_in_contracts: number;
  items: BatchItemResult[];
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
  exceeds_packet_mtu: boolean;
}

export interface SimulationResult {
  chain: "bitcoin" | "ethereum" | "solana";
  chain_name: string;
  algorithm_id: string;
  algorithm_name: string;
  standard: string;
  hybrid_mode: boolean;
  compression_discount_pct: number;
  eth_native_precompile: boolean;
  protocol_model: string;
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
  exceeds_packet_mtu: boolean;
  protocol_warnings: string[];
  note: string;
  all_algorithms: AlgorithmImpactPoint[];
}

export interface ResearchLayer {
  layer_type: string;
  label: string;
  algorithm: string;
  cryptography_class: string;
  quantum_exposure: string;
  implementation_status: string;
  details: string;
  source_title: string;
  source_url: string;
  verified_at: string;
}

export interface ResearchMilestone {
  id: string;
  title: string;
  date: string | null;
  category: string;
  status: string;
  summary: string;
  source_title: string;
  source_url: string;
  verified_at: string;
}

export interface ResearchNetwork {
  slug: string;
  name: string;
  ticker: string;
  consensus_family: string;
  launch_year: number;
  website: string;
  summary: string;
  primary_tx_algorithm: string;
  primary_consensus_algorithm: string;
  primary_pubkey_bytes: number;
  primary_sig_bytes: number;
  hybrid_support: boolean;
  hybrid_notes: string;
  pq_maturity: string;
  posture_summary: string;
  verified_at: string;
  layers: ResearchLayer[];
  milestones: ResearchMilestone[];
}

export interface LibraryArticle {
  id: string;
  title: string;
  category: string;
  reading_minutes: number;
  summary: string;
  sections: { heading: string; body: string }[];
  key_takeaways: string[];
  references: { title: string; url: string }[];
  verified_at: string;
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

export interface LeaderboardEntry {
  label: string;
  category: string;
  chain: string;
  address: string;
  ok: boolean;
  error: string | null;
  scan: AddressScanResult | null;
}

export interface LeaderboardResponse {
  cached: boolean;
  updated_at_utc: string;
  total_entries: number;
  exposed_count: number;
  hash_protected_count: number;
  contract_count: number;
  entries: LeaderboardEntry[];
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  // 45s timeout gracefully accommodates Render free-tier cold starts
  const controller = !init?.signal ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 45000) : null;
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: init?.signal ?? controller?.signal,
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
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const fetchHealth = () => req<Health>("/api/v1/health");
export const fetchSamples = () => req<SampleAddress[]>("/api/v1/scanner/samples");
export const fetchLeaderboard = () => req<LeaderboardResponse>("/api/v1/leaderboard");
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
export const scanBatch = (addresses: string[]) =>
  req<BatchScanSummary>("/api/v1/scanner/batch", {
    method: "POST",
    body: JSON.stringify({ addresses }),
  });

export const runSimulation = (params: {
  chain: "bitcoin" | "ethereum" | "solana";
  algorithm: string;
  hybrid_mode: boolean;
  compression_discount_pct: number;
  eth_native_precompile: boolean;
}) =>
  req<SimulationResult>("/api/v1/simulator/run", {
    method: "POST",
    body: JSON.stringify(params),
  });

export const fetchChains = () => req<ResearchNetwork[]>("/api/v1/chains");
export const fetchLibrary = () => req<LibraryArticle[]>("/api/v1/library");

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

// Server-verified report URLs (no spoofable client-posted JSON)
export const scanReportUrl = (fmt: "pdf" | "csv", address: string, chain = "auto") =>
  `${API_URL}/api/v1/reports/scan/${fmt}?address=${encodeURIComponent(address)}&chain=${chain}`;

export const simReportUrl = (
  fmt: "pdf" | "csv",
  params: {
    chain: string;
    algorithm: string;
    hybrid_mode: boolean;
    compression_discount_pct: number;
    eth_native_precompile: boolean;
  },
) => {
  const qs = new URLSearchParams({
    chain: params.chain,
    algorithm: params.algorithm,
    hybrid_mode: String(params.hybrid_mode),
    compression_discount_pct: String(params.compression_discount_pct),
    eth_native_precompile: String(params.eth_native_precompile),
  });
  return `${API_URL}/api/v1/reports/simulator/${fmt}?${qs.toString()}`;
};

export const chainsCsvUrl = (slugs: string[]) =>
  `${API_URL}/api/v1/reports/chains/csv?networks=${slugs.join(",")}`;
