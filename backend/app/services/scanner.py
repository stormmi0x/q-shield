"""Async read-only on-chain quantum public-key exposure scanner for Bitcoin & Ethereum.

- Validates Base58Check, Bech32/Bech32m, and EIP-55 checksums
- Fixes Bitcoin historical P2PK (including Genesis block #0) and mempool_stats spend detection
- Performs real Ethereum EVM bytecode classical-precompile scanning, EIP-7702 target decoding,
  EIP-1967 proxy resolution, and Gnosis Safe owner exposure checks
- Supports concurrent batch treasury/portfolio scanning (up to 20 addresses)
"""

from __future__ import annotations

import asyncio
import re
from datetime import UTC, datetime
from typing import Any

import httpx

from app.core.config import settings
from app.core.rate_limit import TTLCache
from app.schemas.models import (
    AddressScanResult,
    BatchItemResult,
    BatchScanSummary,
    ContractAuditOut,
    PrecompileFindingOut,
    SafeOwnerOut,
    SampleAddress,
)
from app.services import checksums, evm_audit

CAVEAT = (
    "Measures observed on-chain public-key and classical-cryptography exposure to a future "
    "cryptographically relevant quantum computer (Shor's algorithm). Not a scam score and not "
    "a timeline prediction."
)

# Block #0 Genesis coinbase was P2PK (raw 65-byte uncompressed pubkey published directly on-chain).
# Esplora address APIs only index P2PKH donation outputs for this address, hiding the Genesis P2PK exposure.
KNOWN_P2PK_EXPOSED_BTC: dict[str, str] = {
    "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa": (
        "Bitcoin Genesis Block (#0, 2009-01-03) paid 50 BTC via Pay-to-Public-Key (P2PK), "
        "permanently publishing this address's raw 65-byte uncompressed secp256k1 public key on-chain."
    ),
}

ETH_ADDR_RE = re.compile(r"^0x[a-fA-F0-9]{40}$")
HEX_PRIVKEY_RE = re.compile(r"^(0x)?[a-fA-F0-9]{64}$")
BTC_BASE58_RE = re.compile(r"^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$")
BTC_BECH32_RE = re.compile(r"^(bc1)[ac-hj-np-z02-9]{25,87}$")
BTC_WIF_RE = re.compile(r"^[5KL][1-9A-HJ-NP-Za-km-z]{50,51}$")

SCAN_CACHE = TTLCache(ttl_seconds=30, max_items=256)

SAMPLES: list[SampleAddress] = [
    SampleAddress(
        label="Bitcoin Genesis Address (P2PK + P2PKH)",
        chain="bitcoin",
        address="1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa",
        why_interesting="Block #0 P2PK coinbase permanently exposed Satoshi's raw 65-byte pubkey on-chain.",
    ),
    SampleAddress(
        label="Bitcoin Taproot Example (P2TR)",
        chain="bitcoin",
        address="bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr",
        why_interesting="BIP-341 Taproot embeds a 32-byte tweaked secp256k1 pubkey directly in the output.",
    ),
    SampleAddress(
        label="Ethereum EIP-7702 EOA (vitalik.eth)",
        chain="ethereum",
        address="0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
        why_interesting="Active EOA with live EIP-7702 delegation — decodes delegate target & classical precompiles.",
    ),
    SampleAddress(
        label="Wrapped Ether Contract (WETH9)",
        chain="ethereum",
        address="0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
        why_interesting="Real Ethereum contract bytecode scanned for ecrecover / BN254 / KZG precompiles.",
    ),
]


class ScanError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def detect_and_validate(address: str, requested: str = "auto") -> tuple[str, str, str]:
    """Return (chain, normalized_address, checksum_status). Enforces cryptographic checksums."""
    addr = address.strip()
    if " " in addr:
        raise ScanError("Never paste seed phrases here. Enter a single public address only.", 400)
    if BTC_WIF_RE.match(addr) or HEX_PRIVKEY_RE.match(addr):
        raise ScanError(
            "This looks like a private key, not a public address. Never share private keys.", 400
        )

    is_eth_shape = bool(ETH_ADDR_RE.match(addr))
    is_b58_shape = bool(BTC_BASE58_RE.match(addr))
    is_bech32_shape = bool(BTC_BECH32_RE.match(addr.lower()))

    if requested == "ethereum" or (requested == "auto" and is_eth_shape):
        if not is_eth_shape:
            raise ScanError("Invalid Ethereum address (expected 0x + 40 hex chars).", 400)
        chk = checksums.check_eip55(addr)
        return "ethereum", checksums.to_eip55(addr), chk

    if requested == "bitcoin" or (requested == "auto" and (is_b58_shape or is_bech32_shape)):
        if is_b58_shape:
            if not checksums.verify_base58check(addr):
                raise ScanError("Invalid Bitcoin Base58Check checksum (check for typos).", 400)
            return "bitcoin", addr, "valid_base58check"
        if is_bech32_shape:
            ok, witver = checksums.verify_bech32_btc(addr)
            if not ok:
                raise ScanError("Invalid Bitcoin Bech32/Bech32m checksum (check for typos).", 400)
            return "bitcoin", addr.lower(), f"valid_bech32{'m' if (witver or 0) >= 1 else ''}"
        raise ScanError("Invalid Bitcoin mainnet address (expected 1..., 3..., or bc1...).", 400)

    raise ScanError(
        "Unrecognized address format. Enter a valid Bitcoin (1..., 3..., bc1...) or Ethereum (0x...) address.",
        400,
    )


def classify_btc_script_type(address: str) -> tuple[str, bool]:
    lower = address.lower()
    if lower.startswith("bc1p") and len(lower) == 62:
        return "P2TR (Taproot, SegWit v1)", True
    if lower.startswith("bc1q") and len(lower) == 42:
        return "P2WPKH (Native SegWit v0)", False
    if lower.startswith("bc1q") and len(lower) == 62:
        return "P2WSH (Native SegWit Script Hash)", False
    if address.startswith("1"):
        return "P2PKH (Legacy Pay-to-PubKey-Hash)", False
    if address.startswith("3"):
        return "P2SH (Pay-to-Script-Hash)", False
    return "Bitcoin Script Output", False


def evaluate_bitcoin_stats(
    address: str,
    stats: dict[str, Any],
    data_source: str,
    checksum_status: str = "valid",
    historical_p2pk_detected: bool = False,
) -> AddressScanResult:
    script_type, key_in_output = classify_btc_script_type(address)
    chain_stats = stats.get("chain_stats", {})
    mempool_stats = stats.get("mempool_stats", {})

    funded_sats = int(chain_stats.get("funded_txo_sum", 0))
    spent_sats = int(chain_stats.get("spent_txo_sum", 0))
    funded_cnt = int(chain_stats.get("funded_txo_count", 0))
    spent_cnt = int(chain_stats.get("spent_txo_count", 0))
    mempool_spent = int(mempool_stats.get("spent_txo_count", 0))
    mempool_funded = int(mempool_stats.get("funded_txo_count", 0))
    balance_btc = round(max(funded_sats - spent_sats, 0) / 1e8, 8)

    known_p2pk_note = KNOWN_P2PK_EXPOSED_BTC.get(address)
    if known_p2pk_note:
        historical_p2pk_detected = True

    evidence = [
        f"Address script format: {script_type} (checksum: {checksum_status})",
        f"Confirmed outputs received: {funded_cnt}; confirmed spent: {spent_cnt}",
        f"Mempool unconfirmed activity: +{mempool_funded} received / -{mempool_spent} outgoing spend(s)",
        f"Confirmed balance (Esplora indexed): {balance_btc:.8f} BTC",
    ]

    if historical_p2pk_detected:
        exposed = True
        level = "high_pubkey_exposed"
        score = 95
        script_type = f"{script_type} + Historical P2PK"
        summary = (
            "Raw secp256k1 public key is permanently exposed on-chain via a historical Pay-to-Public-Key "
            "(P2PK) output, even if later P2PKH deposits have never been spent."
        )
        evidence.append(
            known_p2pk_note or "Historical P2PK output observed in on-chain transaction history."
        )
        recs = [
            "Treat this public key as permanently exposed to Shor's algorithm on a future CRQC.",
            "Do not deposit new long-term funds to any address derived from a P2PK-exposed public key.",
        ]
    elif key_in_output:
        exposed = True
        if balance_btc > 0:
            level = "high_pubkey_exposed"
            score = 85
            summary = (
                "Taproot (P2TR) embeds a 32-byte x-only tweaked secp256k1 public key directly in "
                "the output script. Funds here have long-term public-key exposure even before spending."
            )
            recs = [
                "BIP-341 Taproot key-path outputs expose a tweaked public key on-chain immediately.",
                "For cold storage prioritizing hash-hiding today, prefer non-reused Native SegWit (bc1q / P2WPKH).",
                "Track Bitcoin BIP 360 (Pay-to-Merkle-Root) and future post-quantum soft forks.",
            ]
        elif funded_cnt > 0:
            level = "empty_reused"
            score = 20
            summary = "Taproot address currently holds 0 BTC; prior output exposed a tweaked public key."
            recs = ["Do not reuse old addresses; generate a fresh address for future deposits."]
        else:
            level = "empty_unused"
            score = 15
            summary = "Unused Taproot address (0 BTC). Once funded, P2TR outputs expose a tweaked pubkey."
            recs = ["Prefer fresh P2WPKH (bc1q) if minimizing long-exposure public keys."]
        evidence.append("P2TR output scriptPubKey directly encodes a 32-byte x-only secp256k1 pubkey.")
    elif mempool_spent > 0:
        exposed = True
        level = "high_pubkey_exposed"
        score = 90
        summary = (
            "Active unconfirmed outgoing spend detected in the mempool! Spending reveals the raw "
            "secp256k1 public key immediately — do not reuse this address."
        )
        evidence.append(f"{mempool_spent} unconfirmed outgoing spend(s) broadcasting raw pubkey in mempool.")
        recs = [
            "Never send future deposits back to this address once the spend confirms.",
            "Ensure any change output moves to a fresh unused address.",
        ]
    elif spent_cnt > 0 and balance_btc > 0:
        exposed = True
        level = "high_pubkey_exposed"
        score = 90
        summary = (
            "Address reuse detected with active balance: prior spending revealed the raw secp256k1 "
            "public key on-chain, and remaining BTC is still locked to that exposed key."
        )
        evidence.append(f"{spent_cnt} spent output(s) already published the raw pubkey in witness/scriptSig.")
        recs = [
            "Stop reusing this address for new deposits immediately.",
            "Sweep remaining BTC to a brand-new, never-spent Native SegWit (bc1q) address.",
            "Use HD wallet automatic change-address rotation.",
        ]
    elif spent_cnt == 0 and balance_btc > 0:
        exposed = False
        level = "hash_protected"
        score = 25
        summary = (
            "Hash-protected against long-exposure quantum attacks: 0 confirmed or mempool spends "
            "detected, so only a hash of the key/script is visible on-chain."
        )
        evidence.append("0 outgoing spends (confirmed & mempool) — raw secp256k1 pubkey not revealed.")
        recs = [
            "Keep this address receive-only until sweeping the full balance.",
            "When spending later, move 100% of funds to a fresh address (avoid partial reuse).",
        ]
    elif spent_cnt > 0 and balance_btc == 0:
        exposed = True
        level = "empty_reused"
        score = 15
        summary = "Public key was revealed by earlier spending, but confirmed balance is currently 0 BTC."
        evidence.append("Raw pubkey exposed during prior spend(s); current balance is 0 BTC.")
        recs = ["Never send new funds back to this spent address; generate a fresh address instead."]
    else:
        exposed = False
        level = "empty_unused"
        score = 10
        summary = "Fresh, unused Bitcoin address with no on-chain history and no exposed public key."
        evidence.append("No confirmed or mempool transactions observed on mainnet.")
        recs = ["Use each Bitcoin address once; never reuse after spending."]

    return AddressScanResult(
        chain="bitcoin",
        address=address,
        address_type=script_type,
        checksum_status=checksum_status,
        exposure_level=level,
        exposure_score=score,
        pubkey_exposed_on_chain=exposed,
        balance_native=balance_btc,
        balance_unit="BTC",
        outgoing_tx_count=spent_cnt,
        mempool_outgoing_count=mempool_spent,
        incoming_tx_count=funded_cnt,
        data_source=data_source,
        checked_at_utc=datetime.now(UTC).isoformat(),
        summary=summary,
        technical_evidence=evidence,
        recommendations=recs,
        caveat=CAVEAT,
    )


def evaluate_ethereum_state(
    address: str,
    code_hex: str,
    nonce: int,
    balance_wei: int,
    data_source: str,
    checksum_status: str = "valid_checksum",
    contract_audit: ContractAuditOut | None = None,
) -> AddressScanResult:
    balance_eth = round(balance_wei / 1e18, 6)
    code_clean = (code_hex or "0x").lower()
    delegate_target = evm_audit.decode_eip7702_target(code_clean)
    is_eip7702 = delegate_target is not None
    is_contract = code_clean not in ("0x", "0x0", "") and not is_eip7702

    evidence = [
        f"Checksum status: {checksum_status}",
        f"Confirmed ETH balance: {balance_eth:.6f} ETH",
        f"Outgoing transaction nonce: {nonce}",
    ]
    if checksum_status == "invalid_checksum":
        evidence.append("Warning: Mixed-case EIP-55 checksum did not match; normalized to EIP-55.")

    if contract_audit:
        if contract_audit.eip7702_delegate_target:
            evidence.append(
                f"EIP-7702 delegates execution to contract {contract_audit.eip7702_delegate_target}"
            )
        if contract_audit.eip1967_implementation:
            evidence.append(
                f"EIP-1967 proxy implementation detected at {contract_audit.eip1967_implementation}"
            )
        if contract_audit.classical_precompiles:
            names = ", ".join(p.name for p in contract_audit.classical_precompiles)
            evidence.append(f"Bytecode calls classical cryptographic precompile(s): {names}")
        elif is_contract or is_eip7702:
            evidence.append(
                f"Scanned {contract_audit.bytecode_bytes:,} bytes of EVM bytecode: no direct ecrecover/BN254/KZG/BLS precompile call patterns found."
            )
        if contract_audit.safe_owners:
            exp_n = sum(1 for o in contract_audit.safe_owners if o.pubkey_exposed)
            evidence.append(
                f"Gnosis Safe multisig detected with {len(contract_audit.safe_owners)} owner(s); "
                f"{exp_n}/{len(contract_audit.safe_owners)} owner EOAs already have exposed secp256k1 pubkeys."
            )

    if is_eip7702:
        exposed = True
        level = "high_pubkey_exposed"
        score = 80
        addr_type = "EIP-7702 Delegated EOA"
        summary = (
            "EIP-7702 delegation is active on this EOA. While it runs smart-wallet logic at "
            f"{delegate_target}, its root authorization still relies on a classical ECDSA secp256k1 key."
        )
        recs = [
            "EIP-7702 alone does not make an EOA post-quantum safe — the root ECDSA key remains exposed.",
            "Audit the delegated wallet implementation's signature verification & upgrade path.",
        ]
    elif is_contract:
        has_safe_exposed = bool(
            contract_audit and any(o.pubkey_exposed for o in contract_audit.safe_owners)
        )
        has_precompiles = bool(contract_audit and contract_audit.classical_precompiles)
        exposed = has_safe_exposed
        level = "smart_contract_dependent"
        score = 65 if (has_safe_exposed or has_precompiles) else 40
        addr_type = (
            "Gnosis Safe Multisig"
            if (contract_audit and contract_audit.safe_owners)
            else ("Upgradeable Proxy Contract" if (contract_audit and contract_audit.eip1967_implementation) else "Smart Contract / Smart Account")
        )
        if has_safe_exposed:
            summary = (
                "Gnosis Safe multisig detected with classical owner EOAs whose secp256k1 public "
                "keys are already exposed on-chain."
            )
        elif has_precompiles:
            summary = (
                "Smart contract bytecode directly invokes classical elliptic-curve/pairing precompiles "
                "(e.g. ecrecover / BN254 / KZG), creating contract-layer quantum dependencies."
            )
        else:
            summary = (
                "Smart contract with no native EOA private key and no direct classical crypto "
                "precompile calls detected in its runtime bytecode. Still verify admin/owner EOAs."
            )
        recs = [
            "Audit contract owner/admin keys and check whether signature verification can be upgraded.",
            "Replace hardcoded ecrecover/BN254 assumptions with upgradeable or ERC-1271/ERC-4337 verifiers where possible.",
        ]
    elif nonce > 0 and balance_eth > 0:
        exposed = True
        level = "high_pubkey_exposed"
        score = 85
        addr_type = "Externally Owned Account (EOA)"
        summary = (
            "Public key exposed on-chain: this EOA has sent outgoing transaction(s), making its raw "
            "secp256k1 public key permanently recoverable via ECDSA signature recovery (ecrecover)."
        )
        recs = [
            "Separate cold-storage receive-only accounts (nonce 0) from active spending accounts.",
            "Track Ethereum native Account Abstraction / PQ signature migration tools.",
        ]
    elif nonce > 0 and balance_eth == 0:
        exposed = True
        level = "empty_reused"
        score = 35
        addr_type = "Externally Owned Account (EOA)"
        summary = (
            "This EOA has sent outgoing transactions (exposing its secp256k1 pubkey), though native "
            "ETH balance is 0. Note: ERC-20 tokens or NFTs could still sit at this address."
        )
        recs = ["Check for remaining ERC-20/NFT holdings; avoid reusing for long-term cold storage."]
    elif nonce == 0 and balance_eth > 0:
        exposed = False
        level = "hash_protected"
        score = 25
        addr_type = "Receive-Only EOA (Nonce 0)"
        summary = (
            "Hash-protected against standard on-chain tx exposure (nonce 0 — only Keccak-256 hash "
            "is visible). Caveat: off-chain EIP-712 / Permit / Safe signatures relayed by another "
            "account can still expose an EOA's pubkey without incrementing its nonce."
        )
        recs = [
            "Keep this address receive-only (nonce 0) and avoid signing off-chain EIP-712 Permits with it.",
        ]
    else:
        exposed = False
        level = "empty_unused"
        score = 10
        addr_type = "Unused EOA"
        summary = "Unused Ethereum address with 0 ETH and 0 outgoing transactions."
        recs = ["Clean address; remember that any outgoing tx or relayed EIP-712 signature reveals its pubkey."]

    return AddressScanResult(
        chain="ethereum",
        address=address,
        address_type=addr_type,
        checksum_status=checksum_status,
        exposure_level=level,
        exposure_score=score,
        pubkey_exposed_on_chain=exposed,
        balance_native=balance_eth,
        balance_unit="ETH",
        outgoing_tx_count=nonce,
        incoming_tx_count=None,
        is_contract=is_contract,
        is_eip7702_delegated=is_eip7702,
        contract_audit=contract_audit,
        data_source=data_source,
        checked_at_utc=datetime.now(UTC).isoformat(),
        summary=summary,
        technical_evidence=evidence,
        recommendations=recs,
        caveat=CAVEAT,
    )


async def _fetch_btc_live(client: httpx.AsyncClient, address: str) -> tuple[dict[str, Any], bool, str]:
    last_err = "No Bitcoin endpoints configured"
    for base in settings.btc_url_list:
        try:
            r = await client.get(f"{base}/address/{address}")
            if r.status_code != 200:
                last_err = f"{base} HTTP {r.status_code}"
                continue
            stats = r.json()
            p2pk_found = address in KNOWN_P2PK_EXPOSED_BTC
            # For legacy 1... addresses with funded outputs and 0 spends, inspect recent txs for P2PK script types
            if (
                not p2pk_found
                and address.startswith("1")
                and stats.get("chain_stats", {}).get("funded_txo_count", 0) > 0
                and stats.get("chain_stats", {}).get("spent_txo_count", 0) == 0
            ):
                tr = await client.get(f"{base}/address/{address}/txs")
                if tr.status_code == 200 and isinstance(tr.json(), list):
                    for tx in tr.json()[:25]:
                        for vout in tx.get("vout", []):
                            if (
                                vout.get("scriptpubkey_type") == "p2pk"
                                and vout.get("scriptpubkey_address") == address
                            ):
                                p2pk_found = True
                                break
            host = base.split("//")[-1].split("/")[0]
            return stats, p2pk_found, f"Live Bitcoin mainnet ({host})"
        except httpx.HTTPError as e:
            last_err = str(e)
    raise ScanError(f"Could not reach public Bitcoin API ({last_err}). Try again shortly.", 502)


async def _eth_rpc_batch(
    client: httpx.AsyncClient, payload: list[dict[str, Any]]
) -> tuple[dict[int, Any], str]:
    last_err = "No Ethereum RPC endpoints configured"
    for url in settings.eth_url_list:
        try:
            r = await client.post(url, json=payload)
            if r.status_code != 200:
                last_err = f"HTTP {r.status_code}"
                continue
            body = r.json()
            if isinstance(body, list) and all("id" in x for x in body):
                host = url.split("//")[-1].split("/")[0]
                return {x["id"]: x.get("result") for x in body}, host
            last_err = "Unexpected JSON-RPC response"
        except (httpx.HTTPError, ValueError) as e:
            last_err = str(e)
    raise ScanError(f"Could not reach public Ethereum RPC ({last_err}). Try again shortly.", 502)


async def _fetch_eth_live(
    client: httpx.AsyncClient, address: str
) -> tuple[str, int, int, ContractAuditOut | None, str]:
    base_res, host = await _eth_rpc_batch(
        client,
        [
            {"jsonrpc": "2.0", "id": 1, "method": "eth_getCode", "params": [address, "latest"]},
            {"jsonrpc": "2.0", "id": 2, "method": "eth_getTransactionCount", "params": [address, "latest"]},
            {"jsonrpc": "2.0", "id": 3, "method": "eth_getBalance", "params": [address, "latest"]},
            {
                "jsonrpc": "2.0",
                "id": 4,
                "method": "eth_getStorageAt",
                "params": [address, evm_audit.EIP1967_IMPL_SLOT, "latest"],
            },
            {
                "jsonrpc": "2.0",
                "id": 5,
                "method": "eth_call",
                "params": [{"to": address, "data": evm_audit.SAFE_GET_OWNERS_SELECTOR}, "latest"],
            },
        ],
    )
    code_hex = str(base_res.get(1) or "0x")
    nonce = int(base_res.get(2) or "0x0", 16)
    balance_wei = int(base_res.get(3) or "0x0", 16)

    delegate_target = evm_audit.decode_eip7702_target(code_hex)
    impl_addr = evm_audit.decode_eip1967_slot(base_res.get(4))
    is_contract = code_hex.lower() not in ("0x", "0x0", "") and delegate_target is None

    audit: ContractAuditOut | None = None
    if is_contract or delegate_target:
        # Follow EIP-7702 target or EIP-1967 proxy implementation to scan actual logic bytecode
        target_for_code = delegate_target or impl_addr
        inspected_code = code_hex
        if target_for_code:
            try:
                sub, _ = await _eth_rpc_batch(
                    client,
                    [{"jsonrpc": "2.0", "id": 10, "method": "eth_getCode", "params": [target_for_code, "latest"]}],
                )
                if sub.get(10) and str(sub[10]).lower() not in ("0x", ""):
                    inspected_code = str(sub[10])
            except ScanError:
                pass

        findings = [
            PrecompileFindingOut(address_hex=f.address_hex, name=f.name, quantum_note=f.quantum_note)
            for f in evm_audit.scan_bytecode_precompiles(inspected_code)
        ]

        safe_owners: list[SafeOwnerOut] = []
        raw_owners = evm_audit.decode_abi_address_array(base_res.get(5))
        if raw_owners:
            try:
                owner_payload = [
                    {
                        "jsonrpc": "2.0",
                        "id": idx + 1,
                        "method": "eth_getTransactionCount",
                        "params": [owner, "latest"],
                    }
                    for idx, owner in enumerate(raw_owners[:10])
                ]
                owner_nonces, _ = await _eth_rpc_batch(client, owner_payload)
                for idx, owner in enumerate(raw_owners[:10]):
                    o_nonce = int(owner_nonces.get(idx + 1) or "0x0", 16)
                    safe_owners.append(
                        SafeOwnerOut(
                            address=checksums.to_eip55(owner),
                            nonce=o_nonce,
                            pubkey_exposed=o_nonce > 0,
                        )
                    )
            except ScanError:
                pass

        audit = ContractAuditOut(
            bytecode_bytes=max(0, (len(inspected_code) - 2) // 2),
            eip7702_delegate_target=checksums.to_eip55(delegate_target) if delegate_target else None,
            eip1967_implementation=checksums.to_eip55(impl_addr) if impl_addr else None,
            classical_precompiles=findings,
            safe_owners=safe_owners,
        )

    return code_hex, nonce, balance_wei, audit, f"Live Ethereum mainnet RPC ({host})"


async def scan_address(address: str, chain: str = "auto") -> AddressScanResult:
    resolved_chain, clean_addr, chk_status = detect_and_validate(address, chain)
    cache_key = f"{resolved_chain}:{clean_addr}"
    cached = SCAN_CACHE.get(cache_key)
    if cached is not None:
        return cached.model_copy(update={"cache_hit": True})

    async with httpx.AsyncClient(timeout=10.0) as client:
        if resolved_chain == "bitcoin":
            stats, p2pk_found, source = await _fetch_btc_live(client, clean_addr)
            res = evaluate_bitcoin_stats(clean_addr, stats, source, chk_status, p2pk_found)
        else:
            code_hex, nonce, bal_wei, audit, source = await _fetch_eth_live(client, clean_addr)
            res = evaluate_ethereum_state(
                clean_addr, code_hex, nonce, bal_wei, source, chk_status, audit
            )

    SCAN_CACHE.set(cache_key, res)
    return res


async def scan_batch(addresses: list[str]) -> BatchScanSummary:
    sem = asyncio.Semaphore(5)

    async def _one(raw: str) -> BatchItemResult:
        async with sem:
            try:
                res = await scan_address(raw, "auto")
                return BatchItemResult(input_address=raw.strip(), ok=True, result=res)
            except ScanError as e:
                return BatchItemResult(input_address=raw.strip(), ok=False, error=str(e))

    items = await asyncio.gather(*(_one(a) for a in addresses))
    ok_results = [i.result for i in items if i.ok and i.result is not None]

    btc_exp = round(
        sum(r.balance_native for r in ok_results if r.chain == "bitcoin" and r.pubkey_exposed_on_chain), 8
    )
    btc_hash = round(
        sum(r.balance_native for r in ok_results if r.chain == "bitcoin" and not r.pubkey_exposed_on_chain),
        8,
    )
    eth_exp = round(
        sum(
            r.balance_native
            for r in ok_results
            if r.chain == "ethereum" and not r.is_contract and r.pubkey_exposed_on_chain
        ),
        6,
    )
    eth_hash = round(
        sum(
            r.balance_native
            for r in ok_results
            if r.chain == "ethereum" and not r.is_contract and not r.pubkey_exposed_on_chain
        ),
        6,
    )
    eth_contracts = round(
        sum(r.balance_native for r in ok_results if r.chain == "ethereum" and r.is_contract), 6
    )

    return BatchScanSummary(
        total_requested=len(addresses),
        succeeded=len(ok_results),
        failed=len(addresses) - len(ok_results),
        exposed_count=sum(1 for r in ok_results if r.pubkey_exposed_on_chain),
        hash_protected_count=sum(1 for r in ok_results if r.exposure_level == "hash_protected"),
        contract_count=sum(1 for r in ok_results if r.is_contract),
        btc_exposed=btc_exp,
        btc_hash_protected=btc_hash,
        eth_exposed=eth_exp,
        eth_hash_protected=eth_hash,
        eth_in_contracts=eth_contracts,
        items=list(items),
    )
