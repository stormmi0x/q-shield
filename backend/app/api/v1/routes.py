from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from app.core.config import settings
from app.schemas.models import (
    AddressScanRequest,
    AddressScanResult,
    HealthResponse,
    LabAlgorithmInfo,
    LabBenchmarkRequest,
    LabBenchmarkResult,
    LabKemRequest,
    LabKemResult,
    LabSignRequest,
    LabSignResult,
    ReportRequest,
    SampleAddress,
    SimulationRequest,
    SimulationResult,
)
from app.services import crypto_lab, reports, scanner, simulator

router = APIRouter()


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


@router.post("/scanner/analyze", response_model=AddressScanResult)
def analyze_address(req: AddressScanRequest) -> AddressScanResult:
    try:
        return scanner.scan_address(req.address, req.chain)
    except scanner.ScanError as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e


@router.post("/simulator/run", response_model=SimulationResult)
def simulate(req: SimulationRequest) -> SimulationResult:
    try:
        return simulator.run_simulation(
            req.chain, req.algorithm, req.hybrid_mode, req.compression_discount_pct
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/lab/algorithms", response_model=list[LabAlgorithmInfo])
def lab_algorithms() -> list[dict]:
    return crypto_lab.list_algorithms()


@router.post("/lab/sign", response_model=LabSignResult)
def lab_sign(req: LabSignRequest) -> dict:
    try:
        return crypto_lab.run_sign(req.algorithm, req.message, req.tamper_message)
    except crypto_lab.LabError as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e


@router.post("/lab/kem", response_model=LabKemResult)
def lab_kem(req: LabKemRequest) -> dict:
    try:
        return crypto_lab.run_kem(req.algorithm)
    except crypto_lab.LabError as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e


@router.post("/lab/benchmark", response_model=LabBenchmarkResult)
def lab_benchmark(req: LabBenchmarkRequest) -> dict:
    try:
        return crypto_lab.run_benchmark(req.algorithms, req.iterations)
    except crypto_lab.LabError as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e


@router.post("/reports/csv")
def export_csv(req: ReportRequest) -> Response:
    if req.scan is None and req.simulation is None:
        raise HTTPException(status_code=400, detail="Provide a scan or simulation to export.")
    body = reports.build_csv(req.scan, req.simulation)
    name = f'attachment; filename="q-shield-report-{datetime.now(UTC):%Y-%m-%d}.csv"'
    return Response(body, media_type="text/csv", headers={"Content-Disposition": name})


@router.post("/reports/pdf")
def export_pdf(req: ReportRequest) -> Response:
    if req.scan is None and req.simulation is None:
        raise HTTPException(status_code=400, detail="Provide a scan or simulation to export.")
    body = reports.build_pdf(req.scan, req.simulation)
    name = f'attachment; filename="q-shield-report-{datetime.now(UTC):%Y-%m-%d}.pdf"'
    return Response(body, media_type="application/pdf", headers={"Content-Disposition": name})
