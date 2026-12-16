"""Server-verified dated PDF & CSV report builders (never trusts arbitrary client-posted text)."""

from __future__ import annotations

import csv
import io
from datetime import UTC, datetime
from typing import Any

from fpdf import FPDF
from fpdf.enums import XPos, YPos

from app.schemas.models import AddressScanResult, SimulationResult


def _safe(text: str) -> str:
    for a, b in (("\u2014", "-"), ("\u2013", "-"), ("\u2018", "'"), ("\u2019", "'")):
        text = text.replace(a, b)
    return text.encode("latin-1", "replace").decode("latin-1")


def build_scan_csv(scan: AddressScanResult) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["section", "field", "value"])
    w.writerow(["meta", "generated_utc", datetime.now(UTC).isoformat()])
    w.writerow(["scan", "chain", scan.chain])
    w.writerow(["scan", "address", scan.address])
    w.writerow(["scan", "address_type", scan.address_type])
    w.writerow(["scan", "checksum_status", scan.checksum_status])
    w.writerow(["scan", "exposure_level", scan.exposure_level])
    w.writerow(["scan", "exposure_score", scan.exposure_score])
    w.writerow(["scan", "pubkey_exposed_on_chain", scan.pubkey_exposed_on_chain])
    w.writerow(["scan", "balance", f"{scan.balance_native} {scan.balance_unit}"])
    w.writerow(["scan", "outgoing_tx_count", scan.outgoing_tx_count])
    w.writerow(["scan", "mempool_outgoing_count", scan.mempool_outgoing_count])
    w.writerow(["scan", "data_source", scan.data_source])
    w.writerow(["scan", "checked_at_utc", scan.checked_at_utc])
    w.writerow(["scan", "summary", scan.summary])
    return buf.getvalue()


def build_scan_pdf(scan: AddressScanResult) -> bytes:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    def line(text: str, size: int = 10, style: str = "", gap: float = 5.5) -> None:
        pdf.set_font("Helvetica", style, size)
        pdf.multi_cell(0, gap, _safe(text), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    line("PostQScan - Server-Verified On-Chain Quantum Exposure Report", 14, "B", 8)
    line(f"Generated (UTC): {datetime.now(UTC).strftime('%Y-%m-%d %H:%M')} | Checked: {scan.checked_at_utc}", 9)
    pdf.ln(2)
    line(f"Chain: {scan.chain.upper()} | Address: {scan.address}", 9, "B")
    line(
        f"Type: {scan.address_type} | Exposure: {scan.exposure_level} "
        f"(Score: {scan.exposure_score}/100) | Pubkey Exposed: {scan.pubkey_exposed_on_chain}",
        9,
    )
    line(
        f"Balance: {scan.balance_native} {scan.balance_unit} | Outgoing: {scan.outgoing_tx_count} "
        f"| Mempool Outgoing: {scan.mempool_outgoing_count} | Source: {scan.data_source}",
        9,
    )
    line(scan.summary, 9, "I")
    line("On-Chain Technical Evidence:", 9, "B")
    for e in scan.technical_evidence:
        line(f"- {e}", 8.5)
    line("Recommended Hardening Actions:", 9, "B")
    for r in scan.recommendations:
        line(f"- {r}", 8.5)
    pdf.ln(2)
    line(scan.caveat, 8, "I")
    return bytes(pdf.output())


def build_sim_csv(sim: SimulationResult) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["field", "value"])
    w.writerow(["generated_utc", datetime.now(UTC).isoformat()])
    w.writerow(["chain", sim.chain_name])
    w.writerow(["protocol_model", sim.protocol_model])
    w.writerow(["algorithm", f"{sim.algorithm_name} ({sim.standard})"])
    w.writerow(["hybrid_mode", sim.hybrid_mode])
    w.writerow(["compression_discount_pct", sim.compression_discount_pct])
    w.writerow(["baseline_tx_bytes", sim.baseline_tx_bytes])
    w.writerow(["projected_tx_bytes", sim.projected_tx_bytes])
    w.writerow(["tx_size_multiplier", sim.tx_size_multiplier])
    w.writerow(["baseline_tps", sim.baseline_tps])
    w.writerow(["projected_effective_tps", sim.projected_effective_tps])
    w.writerow(["exceeds_packet_mtu", sim.exceeds_packet_mtu])
    return buf.getvalue()


def build_sim_pdf(sim: SimulationResult) -> bytes:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    def line(text: str, size: int = 10, style: str = "", gap: float = 5.5) -> None:
        pdf.set_font("Helvetica", style, size)
        pdf.multi_cell(0, gap, _safe(text), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    line("PostQScan - Post-Quantum Protocol Impact Simulation", 14, "B", 8)
    line(f"Generated (UTC): {datetime.now(UTC).strftime('%Y-%m-%d %H:%M')}", 9)
    line(f"Chain: {sim.chain_name} | Model: {sim.protocol_model}", 9, "B")
    line(
        f"Algorithm: {sim.algorithm_name} ({sim.standard}) | Hybrid: {sim.hybrid_mode} | "
        f"Discount: {sim.compression_discount_pct}%",
        9,
    )
    line(
        f"Tx Size: {sim.baseline_tx_bytes} B -> {sim.projected_tx_bytes} B ({sim.tx_size_multiplier}x) | "
        f"Effective TPS: {sim.baseline_tps} -> {sim.projected_effective_tps} ({sim.tps_retention_pct}%)",
        9,
    )
    for w_msg in sim.protocol_warnings:
        line(f"Warning: {w_msg}", 9, "B")
    line(sim.note, 8.5, "I")
    return bytes(pdf.output())


def build_chains_csv(networks: list[dict[str, Any]]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["network", "ticker", "pq_maturity", "layer", "algorithm", "exposure", "status", "source_url", "verified_at"])
    for n in networks:
        for layer in n["layers"]:
            w.writerow([
                n["name"], n["ticker"], n["pq_maturity"], layer["label"], layer["algorithm"],
                layer["quantum_exposure"], layer["implementation_status"], layer["source_url"], layer["verified_at"],
            ])
    return buf.getvalue()
