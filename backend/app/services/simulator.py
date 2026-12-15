"""Real-protocol-physics PQC Block-Size, Gas, Weight, MTU & Throughput Simulator.

Models:
- Bitcoin: SegWit weight units (4,000,000 WU limit; non-witness x4, witness x1)
- Ethereum: EVM block gas limit (36M gas) + EIP-7623 calldata cost + native precompile vs EVM verifier gas
- Solana: Hard 1,232-byte IPv6/UDP transaction packet MTU cliff + slot throughput
"""

from __future__ import annotations

from dataclasses import dataclass

from app.schemas.models import AlgorithmImpactPoint, SimulationResult


@dataclass(frozen=True)
class PQAlgorithmSpec:
    id: str
    name: str
    standard: str
    pk_bytes: int
    sig_bytes: int
    eth_precompile_gas: int
    eth_evm_verifier_gas: int


PQ_ALGOS: dict[str, PQAlgorithmSpec] = {
    "falcon-512": PQAlgorithmSpec("falcon-512", "Falcon-512", "NIST FN-DSA (draft)", 897, 666, 18_000, 1_450_000),
    "ml-dsa-44": PQAlgorithmSpec("ml-dsa-44", "ML-DSA-44", "NIST FIPS 204", 1312, 2420, 25_000, 2_800_000),
    "ml-dsa-65": PQAlgorithmSpec("ml-dsa-65", "ML-DSA-65", "NIST FIPS 204", 1952, 3309, 32_000, 3_900_000),
    "ml-dsa-87": PQAlgorithmSpec("ml-dsa-87", "ML-DSA-87", "NIST FIPS 204", 2592, 4627, 42_000, 5_200_000),
    "slh-dsa-sha2-128s": PQAlgorithmSpec(
        "slh-dsa-sha2-128s", "SLH-DSA-128s", "NIST FIPS 205", 32, 7856, 55_000, 4_500_000
    ),
}

SOLANA_PACKET_MTU = 1232


def _compute(
    chain_id: str,
    algo: PQAlgorithmSpec,
    hybrid_mode: bool,
    discount_pct: int,
    eth_native_precompile: bool,
) -> tuple[int, int, float, float, float, float, float, float, float, bool, list[str], str]:
    warnings: list[str] = []
    exceeds_mtu = False

    if chain_id == "bitcoin":
        # SegWit weight model: non-witness base 135 B (x4 = 540 WU), 1.5 inputs witness (97 B x 1.5 = 146 B -> 146 WU)
        model = "Bitcoin SegWit Weight Units (4,000,000 WU block limit; 75% witness discount)"
        block_time = 600.0
        tx_per_block = 3000
        base_non_wit = 135
        classical_wit = int(round(1.5 * (64 + 33)))  # 146 B
        base_tx_bytes = base_non_wit + classical_wit
        base_wu = base_non_wit * 4 + classical_wit

        pq_wit = int(round(1.5 * (algo.sig_bytes + algo.pk_bytes) * (1.0 - discount_pct / 100.0)))
        proj_wit = pq_wit + (classical_wit if hybrid_mode else 0)
        proj_tx_bytes = base_non_wit + proj_wit
        proj_wu = base_non_wit * 4 + proj_wit

        # Effective throughput scales by weight units under the 4M WU consensus limit
        wu_mult = proj_wu / base_wu
        size_mult = round(proj_tx_bytes / base_tx_bytes, 2)
        base_tps = round(tx_per_block / block_time, 2)
        proj_tps = round(base_tps / wu_mult, 2)
        base_mb = round((base_tx_bytes * tx_per_block) / 1_000_000, 3)
        proj_mb = round((proj_tx_bytes * tx_per_block) / 1_000_000, 3)
        if proj_mb > 4.0:
            warnings.append(
                f"Projected raw block size ({proj_mb} MB) exceeds 4 MB if keeping 3,000 tx/block; under the 4M WU cap, blocks would fit ~{int(tx_per_block / wu_mult):,} tx."
            )

    elif chain_id == "ethereum":
        # EVM gas-bounded model: 36M block gas limit, avg tx ~180k gas baseline, EIP-7623 calldata ~40 gas/non-zero byte
        model = (
            "Ethereum EVM Gas Model (36M gas limit + EIP-7623 calldata 40 gas/B + "
            + ("native precompile verifier)" if eth_native_precompile else "pure EVM contract verifier)")
        )
        block_time = 12.0
        tx_per_block = 180
        base_payload = 120
        classical_auth = 65  # ECDSA r,s,v (pubkey recovered via ecrecover)
        base_tx_bytes = base_payload + classical_auth
        base_tx_gas = 100_000  # blended simple transfer + DeFi average

        pq_auth = int(round((algo.sig_bytes + algo.pk_bytes) * (1.0 - discount_pct / 100.0)))
        proj_auth = pq_auth + (classical_auth if hybrid_mode else 0)
        proj_tx_bytes = base_payload + proj_auth

        extra_calldata_gas = max(0, proj_auth - classical_auth) * 40  # EIP-7623 floor for high-calldata txs
        verify_gas = algo.eth_precompile_gas if eth_native_precompile else algo.eth_evm_verifier_gas
        proj_tx_gas = base_tx_gas + extra_calldata_gas + verify_gas

        gas_mult = proj_tx_gas / base_tx_gas
        size_mult = round(proj_tx_bytes / base_tx_bytes, 2)
        base_tps = round(tx_per_block / block_time, 2)
        proj_tps = round(base_tps / gas_mult, 2)
        base_mb = round((base_tx_bytes * tx_per_block) / 1_000_000, 3)
        proj_mb = round((proj_tx_bytes * tx_per_block) / 1_000_000, 3)
        if not eth_native_precompile:
            warnings.append(
                f"Without a native EVM precompile, verifying {algo.name} in Solidity/EVM costs ~{verify_gas:,} gas per tx — bottlenecking TPS far more than byte size."
            )
        else:
            warnings.append(
                f"Includes EIP-7623 calldata floor (~{extra_calldata_gas:,} gas) + estimated native precompile (~{verify_gas:,} gas) per tx."
            )

    else:
        # Solana: 0.4s slots + HARD 1,232-byte IPv6/UDP packet MTU!
        model = "Solana Slot Throughput + Hard 1,232-Byte UDP Packet MTU Limit"
        block_time = 0.4
        tx_per_block = 600
        base_payload = 210
        classical_auth = int(round(1.2 * (64 + 32)))
        base_tx_bytes = base_payload + classical_auth

        pq_auth = int(round(1.2 * (algo.sig_bytes + algo.pk_bytes) * (1.0 - discount_pct / 100.0)))
        proj_auth = pq_auth + (classical_auth if hybrid_mode else 0)
        proj_tx_bytes = base_payload + proj_auth

        size_mult = round(proj_tx_bytes / base_tx_bytes, 2)
        base_tps = round(tx_per_block / block_time, 2)
        proj_tps = round(base_tps / size_mult, 2)
        base_mb = round((base_tx_bytes * tx_per_block) / 1_000_000, 3)
        proj_mb = round((proj_tx_bytes * tx_per_block) / 1_000_000, 3)

        if proj_tx_bytes > SOLANA_PACKET_MTU:
            exceeds_mtu = True
            warnings.append(
                f"PROTOCOL CLIFF: Projected tx size ({proj_tx_bytes:,} B) exceeds Solana's hard 1,232-byte UDP packet MTU! A single {algo.name} tx cannot fit in one Solana packet without protocol MTU/fragmentation redesign."
            )

    blocks_per_day = 86_400.0 / block_time
    daily_base_gb = round((base_mb * blocks_per_day) / 1000.0, 2)
    daily_proj_gb = round((proj_mb * blocks_per_day) / 1000.0, 2)

    return (
        base_tx_bytes,
        proj_tx_bytes,
        size_mult,
        base_mb,
        proj_mb,
        base_tps,
        proj_tps,
        daily_base_gb,
        daily_proj_gb,
        exceeds_mtu,
        warnings,
        model,
    )


def run_simulation(
    chain_id: str,
    algorithm_id: str,
    hybrid_mode: bool,
    compression_discount_pct: int,
    eth_native_precompile: bool = True,
) -> SimulationResult:
    if chain_id not in ("bitcoin", "ethereum", "solana"):
        raise ValueError(f"Unsupported chain: {chain_id}")
    if algorithm_id not in PQ_ALGOS:
        raise ValueError(f"Unknown PQ algorithm: {algorithm_id}")
    selected = PQ_ALGOS[algorithm_id]

    (
        base_tx,
        proj_tx,
        mult,
        base_mb,
        proj_mb,
        base_tps,
        proj_tps,
        daily_base,
        daily_proj,
        exceeds_mtu,
        warnings,
        model,
    ) = _compute(chain_id, selected, hybrid_mode, compression_discount_pct, eth_native_precompile)

    points = []
    for algo in PQ_ALGOS.values():
        _, _, m, _, p_mb, _, p_tps, _, _, ex_mtu, _, _ = _compute(
            chain_id, algo, hybrid_mode, compression_discount_pct, eth_native_precompile
        )
        points.append(
            AlgorithmImpactPoint(
                algorithm_id=algo.id,
                name=algo.name,
                standard=algo.standard,
                pubkey_bytes=algo.pk_bytes,
                signature_bytes=algo.sig_bytes,
                tx_size_multiplier=m,
                effective_tps=p_tps,
                block_size_mb=p_mb,
                exceeds_packet_mtu=ex_mtu,
            )
        )

    chain_names = {"bitcoin": "Bitcoin", "ethereum": "Ethereum", "solana": "Solana"}
    note = (
        f"Modeled estimate for {chain_names[chain_id]} using {selected.name} "
        f"({selected.pk_bytes} B pubkey + {selected.sig_bytes} B signature) under {model}. "
        "These are protocol-informed engineering estimates, not live network measurements."
    )

    return SimulationResult(
        chain=chain_id,  # type: ignore[arg-type]
        chain_name=chain_names[chain_id],
        algorithm_id=selected.id,
        algorithm_name=selected.name,
        standard=selected.standard,
        hybrid_mode=hybrid_mode,
        compression_discount_pct=compression_discount_pct,
        eth_native_precompile=eth_native_precompile,
        protocol_model=model,
        baseline_tx_bytes=base_tx,
        projected_tx_bytes=proj_tx,
        tx_size_multiplier=mult,
        baseline_block_size_mb=base_mb,
        projected_block_size_mb=proj_mb,
        baseline_tps=base_tps,
        projected_effective_tps=proj_tps,
        tps_retention_pct=round((proj_tps / base_tps) * 100.0, 1) if base_tps else 0.0,
        daily_growth_baseline_gb=daily_base,
        daily_growth_projected_gb=daily_proj,
        exceeds_packet_mtu=exceeds_mtu,
        protocol_warnings=warnings,
        note=note,
        all_algorithms=points,
    )
