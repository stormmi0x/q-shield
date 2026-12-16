from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import Response

from app.core.config import settings
from app.core.rate_limit import RateLimiter, client_ip
from app.schemas.models import (
    AddressScanRequest,
    AddressScanResult,
    BatchScanRequest,
    BatchScanSummary,
    HealthResponse,
    LabAlgorithmInfo,
    LabBenchmarkRequest,
    LabBenchmarkResult,
    LabKemRequest,
    LabKemResult,
    LabSignRequest,
    LabSignResult,
    SampleAddress,
    SimulationRequest,
    SimulationResult,
)
from app.services import crypto_lab, leaderboard, reports, research, scanner, simulator

router = APIRouter()

SCAN_LIMITER = RateLimiter(max_requests=40, window_seconds=60)
BENCH_LIMITER = RateLimiter(max_requests=15, window_seconds=60)
REPORT_LIMITER = RateLimiter(max_requests=25, window_seconds=60)


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        read_only_mode=True,
        timestamp_utc=datetime.now(UTC).isoformat(),
    )


@router.get("/scanner/samples", response_model=list[SampleAddress])
def scanner_samples() -> list[SampleAddress]:
    return scanner.SAMPLES


@router.get("/leaderboard", response_model=leaderboard.LeaderboardResponse)
async def public_leaderboard() -> leaderboard.LeaderboardResponse:
    return await leaderboard.get_leaderboard()


@router.post("/scanner/analyze", response_model=AddressScanResult)
async def analyze_address(req: AddressScanRequest, request: Request) -> AddressScanResult:
    SCAN_LIMITER.check(client_ip(request))
    try:
        return await scanner.scan_address(req.address, req.chain)
    except scanner.ScanError as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e


@router.post("/scanner/batch", response_model=BatchScanSummary)
async def batch_analyze(req: BatchScanRequest, request: Request) -> BatchScanSummary:
    SCAN_LIMITER.check(client_ip(request))
    return await scanner.scan_batch(req.addresses)


@router.post("/simulator/run", response_model=SimulationResult)
def simulate(req: SimulationRequest) -> SimulationResult:
    try:
        return simulator.run_simulation(
            req.chain,
            req.algorithm,
            req.hybrid_mode,
            req.compression_discount_pct,
            req.eth_native_precompile,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


# Merged 8-chain research hub (zero N+1, cached)
@router.get("/chains")
def list_chains(q: str | None = None, status: str | None = None) -> list[dict[str, Any]]:
    return research.list_networks(q=q, status=status)


@router.get("/chains/compare")
def compare_chains(networks: str = Query(..., min_length=1)) -> dict[str, Any]:
    slugs = [s.strip() for s in networks.split(",") if s.strip()]
    if not 1 <= len(slugs) <= 5 or len(set(slugs)) != len(slugs):
        raise HTTPException(status_code=400, detail="Select 1 to 5 distinct networks.")
    try:
        found = research.compare_networks(slugs)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    return {"networks": found, "max_allowed": 5}


@router.get("/chains/{slug}")
def chain_detail(slug: str) -> dict[str, Any]:
    found = research.get_network(slug)
    if found is None:
        raise HTTPException(status_code=404, detail="Network not found")
    return found


@router.get("/library")
def get_library() -> list[dict[str, Any]]:
    return research.list_library()


# Live disposable-key Cryptography Lab
@router.get("/lab/algorithms", response_model=list[LabAlgorithmInfo])
def lab_algorithms() -> list[dict]:
    return crypto_lab.list_algorithms()


@router.post("/lab/sign", response_model=LabSignResult)
def lab_sign(req: LabSignRequest, request: Request) -> dict:
    BENCH_LIMITER.check(client_ip(request))
    try:
        return crypto_lab.run_sign(req.algorithm, req.message, req.tamper_message)
    except crypto_lab.LabError as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e


@router.post("/lab/kem", response_model=LabKemResult)
def lab_kem(req: LabKemRequest, request: Request) -> dict:
    BENCH_LIMITER.check(client_ip(request))
    try:
        return crypto_lab.run_kem(req.algorithm)
    except crypto_lab.LabError as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e


@router.post("/lab/benchmark", response_model=LabBenchmarkResult)
def lab_benchmark(req: LabBenchmarkRequest, request: Request) -> dict:
    BENCH_LIMITER.check(client_ip(request))
    try:
        return crypto_lab.run_benchmark(req.algorithms, req.iterations)
    except crypto_lab.LabError as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e


# Server-verified PDF & CSV reports (never trust arbitrary client-posted text)
@router.get("/reports/scan/{fmt}")
async def export_scan_report(
    fmt: str,
    address: str = Query(..., min_length=10, max_length=128),
    chain: str = Query(default="auto"),
    request: Request = None,  # type: ignore[assignment]
) -> Response:
    if request is not None:
        REPORT_LIMITER.check(client_ip(request))
    if fmt not in ("pdf", "csv"):
        raise HTTPException(status_code=400, detail="Format must be pdf or csv")
    try:
        scan = await scanner.scan_address(address, chain)
    except scanner.ScanError as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e
    stamp = datetime.now(UTC).strftime("%Y-%m-%d")
    if fmt == "pdf":
        return Response(
            reports.build_scan_pdf(scan),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="postqscan-scan-{stamp}.pdf"'},
        )
    return Response(
        reports.build_scan_csv(scan),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="postqscan-scan-{stamp}.csv"'},
    )


@router.get("/reports/simulator/{fmt}")
def export_sim_report(
    fmt: str,
    chain: str = "bitcoin",
    algorithm: str = "ml-dsa-44",
    hybrid_mode: bool = False,
    compression_discount_pct: int = 0,
    eth_native_precompile: bool = True,
    request: Request = None,  # type: ignore[assignment]
) -> Response:
    if request is not None:
        REPORT_LIMITER.check(client_ip(request))
    if fmt not in ("pdf", "csv"):
        raise HTTPException(status_code=400, detail="Format must be pdf or csv")
    try:
        sim = simulator.run_simulation(
            chain, algorithm, hybrid_mode, compression_discount_pct, eth_native_precompile
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    stamp = datetime.now(UTC).strftime("%Y-%m-%d")
    if fmt == "pdf":
        return Response(
            reports.build_sim_pdf(sim),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="postqscan-sim-{stamp}.pdf"'},
        )
    return Response(
        reports.build_sim_csv(sim),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="postqscan-sim-{stamp}.csv"'},
    )


@router.get("/reports/chains/csv")
def export_chains_csv(networks: str | None = None) -> Response:
    nets = (
        research.compare_networks([s.strip() for s in networks.split(",") if s.strip()])
        if networks
        else research.list_networks()
    )
    stamp = datetime.now(UTC).strftime("%Y-%m-%d")
    return Response(
        reports.build_chains_csv(nets),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="postqscan-chains-{stamp}.csv"'},
    )
