"""Dated PDF and CSV audit report generation for Q-Shield scans and simulations."""

from __future__ import annotations

import csv
import io
from datetime import UTC, datetime

from fpdf import FPDF
from fpdf.enums import XPos, YPos

from app.schemas.models import AddressScanResult, SimulationResult


def _safe(text: str) -> str:
    for a, b in (("\u2014", "-"), ("\u2013", "-"), ("\u2018", "'"), ("\u2019", "'")):
        text = text.replace(a, b)
    return text.encode("latin-1", "replace").decode("latin-1")


def build_csv(scan: AddressScanResult | None, sim: SimulationResult | None) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["section", "field", "value"])
    w.writerow(["meta", "generated_utc", datetime.now(UTC).isoformat()])
    if scan:
        w.writerow(["address_scan", "chain", scan.chain])
        w.writerow(["address_scan", "address", scan.address])
        w.writerow(["address_scan", "address_type", scan.address_type])
        w.writerow(["address_scan", "exposure_level", scan.exposure_level])
        w.writerow(["address_scan", "exposure_score", scan.exposure_score])
        w.writerow(["address_scan", "pubkey_exposed_on_chain", scan.pubkey_exposed_on_chain])
        w.writerow(["address_scan", "balance", f"{scan.balance_native} {scan.balance_unit}"])
        w.writerow(["address_scan", "outgoing_tx_count", scan.outgoing_tx_count])
        w.writerow(["address_scan", "data_source", scan.data_source])
        w.writerow(["address_scan", "checked_at_utc", scan.checked_at_utc])
        w.writerow(["address_scan", "summary", scan.summary])
    if sim:
        w.writerow(["simulation", "chain", sim.chain_name])
        w.writerow(["simulation", "algorithm", f"{sim.algorithm_name} ({sim.standard})"])
        w.writerow(["simulation", "hybrid_mode", sim.hybrid_mode])
        w.writerow(["simulation", "compression_discount_pct", sim.compression_discount_pct])
        w.writerow(["simulation", "baseline_tx_bytes", sim.baseline_tx_bytes])
        w.writerow(["simulation", "projected_tx_bytes", sim.projected_tx_bytes])
        w.writerow(["simulation", "tx_size_multiplier", sim.tx_size_multiplier])
        w.writerow(["simulation", "baseline_tps", sim.baseline_tps])
        w.writerow(["simulation", "projected_effective_tps", sim.projected_effective_tps])
        w.writerow(["simulation", "daily_growth_projected_gb", sim.daily_growth_projected_gb])
    return buf.getvalue()


def build_pdf(scan: AddressScanResult | None, sim: SimulationResult | None) -> bytes:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    def line(text: str, size: int = 10, style: str = "", gap: float = 5.5) -> None:
        pdf.set_font("Helvetica", style, size)
        pdf.multi_cell(0, gap, _safe(text), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    line("Q-Shield - On-Chain Quantum Exposure & PQC Impact Report", 15, "B", 8)
    line(f"Generated (UTC): {datetime.now(UTC).strftime('%Y-%m-%d %H:%M')}", 9)
    pdf.ln(2)

    if scan:
        line("1. On-Chain Address Quantum Exposure Audit", 12, "B", 7)
        line(f"Chain: {scan.chain.upper()} | Address: {scan.address}", 9, "B")
        line(
            f"Type: {scan.address_type} | Exposure: {scan.exposure_level} "
            f"(Score: {scan.exposure_score}/100) | Pubkey Exposed: {scan.pubkey_exposed_on_chain}",
            9,
        )
        line(
            f"Balance: {scan.balance_native} {scan.balance_unit} | Outgoing txs: "
            f"{scan.outgoing_tx_count} | Source: {scan.data_source}",
            9,
        )
        line(scan.summary, 9, "I")
        line("Evidence:", 9, "B")
        for e in scan.technical_evidence:
            line(f"- {e}", 8.5)
        line("Recommendations:", 9, "B")
        for r in scan.recommendations:
            line(f"- {r}", 8.5)
        line(scan.caveat, 8, "I")
        pdf.ln(3)

    if sim:
        line("2. Post-Quantum Block-Size & Throughput Simulation", 12, "B", 7)
        line(
            f"Chain: {sim.chain_name} | Algorithm: {sim.algorithm_name} ({sim.standard}) | "
            f"Hybrid: {sim.hybrid_mode} | Discount: {sim.compression_discount_pct}%",
            9,
            "B",
        )
        line(
            f"Tx Size: {sim.baseline_tx_bytes} B -> {sim.projected_tx_bytes} B "
            f"({sim.tx_size_multiplier}x) | Block Size: {sim.baseline_block_size_mb} MB -> "
            f"{sim.projected_block_size_mb} MB",
            9,
        )
        line(
            f"Effective TPS (fixed block budget): {sim.baseline_tps} -> "
            f"{sim.projected_effective_tps} ({sim.tps_retention_pct}% retained) | "
            f"Daily growth: {sim.daily_growth_baseline_gb} GB -> {sim.daily_growth_projected_gb} GB",
            9,
        )
        line(sim.note, 8.5, "I")

    return bytes(pdf.output())
