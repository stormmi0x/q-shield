"""Live Public Treasuries & Famous Wallets Quantum Exposure Leaderboard.

Scans well-known public Bitcoin & Ethereum mainnet addresses and caches results for 5 minutes
to stay fast and respect free public RPC/explorer rate limits.
"""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime

from pydantic import BaseModel

from app.core.rate_limit import TTLCache
from app.schemas.models import AddressScanResult
from app.services import scanner


class LeaderboardEntry(BaseModel):
    label: str
    category: str
    chain: str
    address: str
    ok: bool
    error: str | None = None
    scan: AddressScanResult | None = None


class LeaderboardResponse(BaseModel):
    cached: bool
    updated_at_utc: str
    total_entries: int
    exposed_count: int
    hash_protected_count: int
    contract_count: int
    entries: list[LeaderboardEntry]


WATCHLIST: list[tuple[str, str, str, str]] = [
    (
        "Bitcoin Genesis Block #0 (Satoshi)",
        "Historic Bitcoin",
        "bitcoin",
        "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa",
    ),
    (
        "Bitfinex Cold Storage (SegWit P2WSH)",
        "Exchange Cold Wallet",
        "bitcoin",
        "bc1qgdjqv0av3q56jvd82tkdjpy7gdp9ut8tlqmgrpmv24sq90ecnvqqjwvw97",
    ),
    (
        "Bitcoin Taproot Reference (P2TR)",
        "Taproot Output",
        "bitcoin",
        "bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr",
    ),
    (
        "Vitalik Buterin (vitalik.eth)",
        "Founder EOA / EIP-7702",
        "ethereum",
        "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
    ),
    (
        "Ethereum Foundation Multisig",
        "Foundation Treasury",
        "ethereum",
        "0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe",
    ),
    (
        "Ethereum Beacon Deposit Contract",
        "Core Protocol Contract",
        "ethereum",
        "0x00000000219ab540356cBB839Cbe05303d7705Fa",
    ),
    (
        "Wrapped Ether (WETH9)",
        "DeFi Core Contract",
        "ethereum",
        "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
    ),
]

LEADERBOARD_CACHE = TTLCache(ttl_seconds=300, max_items=4)


async def get_leaderboard() -> LeaderboardResponse:
    cached = LEADERBOARD_CACHE.get("main")
    if cached is not None:
        return cached.model_copy(update={"cached": True})

    sem = asyncio.Semaphore(4)

    async def _scan_one(label: str, category: str, chain: str, address: str) -> LeaderboardEntry:
        async with sem:
            try:
                res = await scanner.scan_address(address, chain)
                return LeaderboardEntry(
                    label=label, category=category, chain=chain, address=res.address, ok=True, scan=res
                )
            except scanner.ScanError as e:
                return LeaderboardEntry(
                    label=label, category=category, chain=chain, address=address, ok=False, error=str(e)
                )

    entries = list(await asyncio.gather(*(_scan_one(*row) for row in WATCHLIST)))
    ok_scans = [e.scan for e in entries if e.ok and e.scan is not None]
    resp = LeaderboardResponse(
        cached=False,
        updated_at_utc=datetime.now(UTC).isoformat(),
        total_entries=len(entries),
        exposed_count=sum(1 for s in ok_scans if s.pubkey_exposed_on_chain),
        hash_protected_count=sum(1 for s in ok_scans if s.exposure_level == "hash_protected"),
        contract_count=sum(1 for s in ok_scans if s.is_contract),
        entries=entries,
    )
    LEADERBOARD_CACHE.set("main", resp)
    return resp
