from typing import Literal

from pydantic import BaseModel, Field

Chain = Literal["bitcoin", "ethereum"]
SimChain = Literal["bitcoin", "ethereum", "solana"]
ExposureLevel = Literal[
    "high_pubkey_exposed",
    "hash_protected",
    "smart_contract_dependent",
    "empty_reused",
    "empty_unused",
]


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    environment: str
    read_only_mode: Literal[True]
    timestamp_utc: str


class SampleAddress(BaseModel):
    label: str
    chain: Chain
    address: str
    why_interesting: str


class PrecompileFindingOut(BaseModel):
    address_hex: str
    name: str
    quantum_note: str


class SafeOwnerOut(BaseModel):
    address: str
    nonce: int
    pubkey_exposed: bool


class ContractAuditOut(BaseModel):
    bytecode_bytes: int
    eip7702_delegate_target: str | None = None
    eip1967_implementation: str | None = None
    classical_precompiles: list[PrecompileFindingOut] = []
    safe_owners: list[SafeOwnerOut] = []


class AddressScanRequest(BaseModel):
    address: str = Field(min_length=10, max_length=128)
    chain: Literal["auto", "bitcoin", "ethereum"] = "auto"


class AddressScanResult(BaseModel):
    chain: Chain
    address: str
    address_type: str
    checksum_status: str
    exposure_level: ExposureLevel
    exposure_score: int = Field(ge=0, le=100)
    pubkey_exposed_on_chain: bool
    balance_native: float
    balance_unit: Literal["BTC", "ETH"]
    outgoing_tx_count: int
    mempool_outgoing_count: int = 0
    incoming_tx_count: int | None = None
    is_contract: bool = False
    is_eip7702_delegated: bool = False
    contract_audit: ContractAuditOut | None = None
    cache_hit: bool = False
    data_source: str
    checked_at_utc: str
    summary: str
    technical_evidence: list[str]
    recommendations: list[str]
    caveat: str


class BatchScanRequest(BaseModel):
    addresses: list[str] = Field(min_length=1, max_length=20)


class BatchItemResult(BaseModel):
    input_address: str
    ok: bool
    error: str | None = None
    result: AddressScanResult | None = None


class BatchScanSummary(BaseModel):
    total_requested: int
    succeeded: int
    failed: int
    exposed_count: int
    hash_protected_count: int
    contract_count: int
    btc_exposed: float
    btc_hash_protected: float
    eth_exposed: float
    eth_hash_protected: float
    eth_in_contracts: float
    items: list[BatchItemResult]


class SimulationRequest(BaseModel):
    chain: SimChain = "bitcoin"
    algorithm: str = "ml-dsa-44"
    hybrid_mode: bool = False
    compression_discount_pct: int = Field(default=0, ge=0, le=75)
    eth_native_precompile: bool = True


class AlgorithmImpactPoint(BaseModel):
    algorithm_id: str
    name: str
    standard: str
    pubkey_bytes: int
    signature_bytes: int
    tx_size_multiplier: float
    effective_tps: float
    block_size_mb: float
    exceeds_packet_mtu: bool = False


class SimulationResult(BaseModel):
    chain: SimChain
    chain_name: str
    algorithm_id: str
    algorithm_name: str
    standard: str
    hybrid_mode: bool
    compression_discount_pct: int
    eth_native_precompile: bool
    protocol_model: str
    baseline_tx_bytes: int
    projected_tx_bytes: int
    tx_size_multiplier: float
    baseline_block_size_mb: float
    projected_block_size_mb: float
    baseline_tps: float
    projected_effective_tps: float
    tps_retention_pct: float
    daily_growth_baseline_gb: float
    daily_growth_projected_gb: float
    exceeds_packet_mtu: bool
    protocol_warnings: list[str]
    note: str
    all_algorithms: list[AlgorithmImpactPoint]


class LabAlgorithmInfo(BaseModel):
    id: str
    name: str
    kind: Literal["signature", "kem"]
    standard: str
    is_post_quantum: bool
    public_key_bytes_spec: int
    sig_or_ct_bytes_spec: int
    note: str


class LabSignRequest(BaseModel):
    algorithm: str = "ml-dsa-44"
    message: str = Field(default="PostQScan disposable educational test", max_length=1024)
    tamper_message: bool = False


class LabSignResult(BaseModel):
    algorithm: str
    disposable_educational_only: Literal[True]
    public_key_bytes: int
    signature_bytes: int
    public_key_preview_hex: str
    signature_preview_hex: str
    verified: bool
    tamper_tested: bool
    keygen_ms: float
    sign_ms: float
    verify_ms: float
    note: str


class LabKemRequest(BaseModel):
    algorithm: str = "ml-kem-768"


class LabKemResult(BaseModel):
    algorithm: str
    disposable_educational_only: Literal[True]
    is_signature_scheme: Literal[False]
    public_key_bytes: int
    ciphertext_bytes: int
    shared_secret_bytes: int
    public_key_preview_hex: str
    ciphertext_preview_hex: str
    shared_secret_preview_hex: str
    secrets_match: bool
    keygen_ms: float
    encapsulate_ms: float
    decapsulate_ms: float
    note: str


class LabBenchmarkRequest(BaseModel):
    algorithms: list[str] = Field(min_length=1, max_length=7)
    iterations: int = Field(default=5, ge=1, le=10)


class LabBenchmarkRow(BaseModel):
    algorithm: str
    name: str
    kind: Literal["signature", "kem"]
    is_post_quantum: bool
    iterations: int
    avg_keygen_ms: float
    avg_op1_ms: float
    avg_op2_ms: float
    public_key_bytes: int
    sig_or_ct_bytes: int


class LabBenchmarkResult(BaseModel):
    disposable_educational_only: Literal[True]
    results: list[LabBenchmarkRow]
