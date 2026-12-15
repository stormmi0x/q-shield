"""PQC Block-Size, Throughput (TPS), and Node Bandwidth Impact Simulator.

Uses verified NIST FIPS 204/205 and Falcon byte sizes to model blockspace impact.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.schemas.models import AlgorithmImpactPoint, SimulationResult


@dataclass(frozen=True)
class ChainBaseline:
    id: str
    name: str
    block_time_sec: float
    tx_per_block: int
    base_tx_bytes: int  # non-signature tx payload bytes
    sig_count_per_tx: float  # average signatures per tx (e.g. BTC multi-input)
    classical_pk_bytes: int
    classical_sig_bytes: int
    pubkeys_in_tx: bool  # Ethereum recovers EOA pubkey via ecrecover; PQ schemes must send pubkey!


@dataclass(frozen=True)
class PQAlgorithmSpec:
    id: str
    name: str
    standard: str
    pk_bytes: int
    sig_bytes: int


CHAINS: dict[str, ChainBaseline] = {
    "bitcoin": ChainBaseline(
        id="bitcoin",
        name="Bitcoin",
        block_time_sec=600.0,
        tx_per_block=3000,
        base_tx_bytes=135,
        sig_count_per_tx=1.5,
        classical_pk_bytes=33,
        classical_sig_bytes=64,
        pubkeys_in_tx=True,
    ),
    "ethereum": ChainBaseline(
        id="ethereum",
        name="Ethereum",
        block_time_sec=12.0,
        tx_per_block=170,
        base_tx_bytes=120,
        sig_count_per_tx=1.0,
        classical_pk_bytes=0,  # ECDSA uses ecrecover today; PQ signatures must ship the public key
        classical_sig_bytes=65,
        pubkeys_in_tx=False,
    ),
    "solana": ChainBaseline(
        id="solana",
        name="Solana",
        block_time_sec=0.4,
        tx_per_block=600,
        base_tx_bytes=210,
        sig_count_per_tx=1.2,
        classical_pk_bytes=32,
        classical_sig_bytes=64,
        pubkeys_in_tx=True,
    ),
}

PQ_ALGOS: dict[str, PQAlgorithmSpec] = {
    "falcon-512": PQAlgorithmSpec("falcon-512", "Falcon-512", "NIST FN-DSA (draft)", 897, 666),
    "ml-dsa-44": PQAlgorithmSpec("ml-dsa-44", "ML-DSA-44", "NIST FIPS 204", 1312, 2420),
    "ml-dsa-65": PQAlgorithmSpec("ml-dsa-65", "ML-DSA-65", "NIST FIPS 204", 1952, 3309),
    "ml-dsa-87": PQAlgorithmSpec("ml-dsa-87", "ML-DSA-87", "NIST FIPS 204", 2592, 4627),
    "slh-dsa-sha2-128s": PQAlgorithmSpec(
        "slh-dsa-sha2-128s", "SLH-DSA-128s", "NIST FIPS 205", 32, 7856
    ),
}


def _compute_for_algo(
    chain: ChainBaseline,
    algo: PQAlgorithmSpec,
    hybrid_mode: bool,
    discount_pct: int,
) -> tuple[int, int, float, float, float, float, float, float]:
    classical_auth = int(
        round(chain.sig_count_per_tx * (chain.classical_sig_bytes + chain.classical_pk_bytes))
    )
    baseline_tx = chain.base_tx_bytes + classical_auth

    pq_raw_auth = chain.sig_count_per_tx * (algo.sig_bytes + algo.pk_bytes)
    effective_pq_auth = pq_raw_auth * (1.0 - discount_pct / 100.0)
    projected_auth = int(round(effective_pq_auth + (classical_auth if hybrid_mode else 0)))
    projected_tx = chain.base_tx_bytes + projected_auth

    multiplier = round(projected_tx / baseline_tx, 2)
    baseline_block_mb = round((baseline_tx * chain.tx_per_block) / 1_000_000, 3)
    projected_block_mb = round((projected_tx * chain.tx_per_block) / 1_000_000, 3)

    baseline_tps = round(chain.tx_per_block / chain.block_time_sec, 2)
    # Under fixed block-size budget, throughput scales inversely with tx size multiplier
    projected_tps = round(baseline_tps / multiplier, 2)

    blocks_per_day = 86400.0 / chain.block_time_sec
    daily_base_gb = round((baseline_block_mb * blocks_per_day) / 1000.0, 2)
    daily_proj_gb = round((projected_block_mb * blocks_per_day) / 1000.0, 2)

    return (
        baseline_tx,
        projected_tx,
        multiplier,
        baseline_block_mb,
        projected_block_mb,
        baseline_tps,
        projected_tps,
        daily_base_gb,
        daily_proj_gb,
    )


def run_simulation(
    chain_id: str, algorithm_id: str, hybrid_mode: bool, compression_discount_pct: int
) -> SimulationResult:
    chain = CHAINS[chain_id]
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
    ) = _compute_for_algo(chain, selected, hybrid_mode, compression_discount_pct)

    points = []
    for algo in PQ_ALGOS.values():
        _, _, m, _, p_mb, _, p_tps, _, _ = _compute_for_algo(
            chain, algo, hybrid_mode, compression_discount_pct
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
            )
        )

    note = (
        f"Modeled estimate using {selected.name} ({selected.pk_bytes} B pubkey + "
        f"{selected.sig_bytes} B signature). Because post-quantum schemes do not support "
        "ECDSA-style public-key recovery, both signature and public key count toward blockspace "
        "unless aggregated (simulated via the compression/aggregation discount slider)."
    )

    return SimulationResult(
        chain=chain.id,  # type: ignore[arg-type]
        chain_name=chain.name,
        algorithm_id=selected.id,
        algorithm_name=selected.name,
        standard=selected.standard,
        hybrid_mode=hybrid_mode,
        compression_discount_pct=compression_discount_pct,
        baseline_tx_bytes=base_tx,
        projected_tx_bytes=proj_tx,
        tx_size_multiplier=mult,
        baseline_block_size_mb=base_mb,
        projected_block_size_mb=proj_mb,
        baseline_tps=base_tps,
        projected_effective_tps=proj_tps,
        tps_retention_pct=round((proj_tps / base_tps) * 100.0, 1),
        daily_growth_baseline_gb=daily_base,
        daily_growth_projected_gb=daily_proj,
        note=note,
        all_algorithms=points,
    )
