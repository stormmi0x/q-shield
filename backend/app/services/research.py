"""Cached, zero-N+1 loader for the merged 8-chain research database & educational library."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).resolve().parents[3] / "data" / "research"


@lru_cache(maxsize=1)
def _load_networks() -> tuple[dict[str, Any], ...]:
    raw = json.loads((DATA_DIR / "networks.json").read_text(encoding="utf-8"))
    return tuple(raw)


@lru_cache(maxsize=1)
def _load_algorithms() -> tuple[dict[str, Any], ...]:
    raw = json.loads((DATA_DIR / "algorithms.json").read_text(encoding="utf-8"))
    return tuple(raw)


@lru_cache(maxsize=1)
def _load_library() -> tuple[dict[str, Any], ...]:
    raw = json.loads((DATA_DIR / "library.json").read_text(encoding="utf-8"))
    return tuple(raw)


def list_networks(q: str | None = None, status: str | None = None) -> list[dict[str, Any]]:
    nets = list(_load_networks())
    out = []
    for n in nets:
        if status and n["pq_maturity"] != status:
            continue
        if q:
            needle = q.strip().lower()
            hay = " ".join(
                [n["name"], n["ticker"], n["primary_tx_algorithm"], n["primary_consensus_algorithm"]]
                + [layer["algorithm"] for layer in n["layers"]]
            ).lower()
            if needle not in hay:
                continue
        out.append(n)
    return out


def get_network(slug: str) -> dict[str, Any] | None:
    return next((n for n in _load_networks() if n["slug"] == slug), None)


def compare_networks(slugs: list[str]) -> list[dict[str, Any]]:
    by_slug = {n["slug"]: n for n in _load_networks()}
    result = []
    for s in slugs:
        if s not in by_slug:
            raise ValueError(f"Unknown network: {s}")
        result.append(by_slug[s])
    return result


def list_algorithms() -> list[dict[str, Any]]:
    return list(_load_algorithms())


def list_library() -> list[dict[str, Any]]:
    return list(_load_library())
