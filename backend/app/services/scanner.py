"""Read-only on-chain quantum public-key exposure scanner for Bitcoin and Ethereum.

Only inspects public blockchain state. Rejects private keys and never signs or broadcasts.
"""

from __future__ import annotations

import re
from datetime import UTC, datetime
from typing import Any

import httpx

from app.core.config import settings
from app.schemas.models import AddressScanResult, SampleAddress

CAVEAT = (
    "This score measures observed on-chain public-key exposure to a future cryptographically "
    "relevant quantum computer (Shor's algorithm). It is NOT a scam score and NOT a prediction "
    "of when quantum hardware will reach cryptographic scale."
)

ETH_ADDR_RE = re.compile(r"^0x[a-fA-F0-9]{40}$")
HEX_PRIVKEY_RE = re.compile(r"^(0x)?[a-fA-F0-9]{64}$")
BTC_BASE58_RE = re.compile(r"^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$")
BTC_BECH32_RE = re.compile(r"^(bc1)[ac-hj-np-z02-9]{25,87}$")
BTC_WIF_RE = re.compile(r"^[5KL][1-9A-HJ-NP-Za-km-z]{50,51}$")

SAMPLES: list[SampleAddress] = [
    SampleAddress(
        label="Bitcoin Genesis Address (P2PKH)",
        chain="bitcoin",
        address="1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa",
        why_interesting="Historic P2PKH address receiving donations; compare hash protection vs spend history.",
    ),
    SampleAddress(
        label="Bitcoin Taproot Example (P2TR)",
        chain="bitcoin",
        address="bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr",
        why_interesting="BIP-341 Taproot address — embeds a 32-byte tweaked secp256k1 pubkey directly in the output.",
    ),
    SampleAddress(
        label="Ethereum Active EOA (vitalik.eth)",
        chain="ethereum",
        address="0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
        why_interesting="Active Ethereum EOA with outgoing transactions — secp256k1 pubkey is recoverable via ecrecover.",
    ),
    SampleAddress(
        label="Ethereum Beacon Deposit Contract",
        chain="ethereum",
        address="0x00000000219ab540356cBB839Cbe05303d7705Fa",
        why_interesting="Smart contract (no EOA private key); quantum risk depends on contract and consensus layers.",
    ),
]


class ScanError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def detect_chain(address: str, requested: str = "auto") -> tuple[str, str]:
    addr = address.strip()
    if " " in addr:
        raise ScanError("Never paste seed phrases here. Enter a single public address only.", 400)
    if BTC_WIF_RE.match(addr) or HEX_PRIVKEY_RE.match(addr):
        raise ScanError(
            "This looks like a private key, not a public address. Never share private keys.", 400
        )

    is_eth = bool(ETH_ADDR_RE.match(addr))
    is_btc = bool(BTC_BASE58_RE.match(addr) or BTC_BECH32_RE.match(addr.lower()))

    if requested == "ethereum":
        if not is_eth:
            raise ScanError("Invalid Ethereum address (expected 0x followed by 40 hex chars).", 400)
        return "ethereum", addr
    if requested == "bitcoin":
        if not is_btc:
            raise ScanError("Invalid Bitcoin mainnet address (expected 1..., 3..., or bc1...).", 400)
        return "bitcoin", addr.lower() if addr.lower().startswith("bc1") else addr

    if is_eth:
        return "ethereum", addr
    if is_btc:
        return "bitcoin", addr.lower() if addr.lower().startswith("bc1") else addr
    raise ScanError(
        "Unrecognized address format. Enter a Bitcoin (1..., 3..., bc1...) or Ethereum (0x...) address.",
        400,
    )


def classify_btc_script_type(address: str) -> tuple[str, bool]:
    """Return (script_type_label, exposes_pubkey_before_spend)."""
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
    address: str, stats: dict[str, Any], data_source: str
) -> AddressScanResult:
    script_type, key_in_output = classify_btc_script_type(address)
    chain_stats = stats.get("chain_stats", {})
    funded_sats = int(chain_stats.get("funded_txo_sum", 0))
    spent_sats = int(chain_stats.get("spent_txo_sum", 0))
    funded_cnt = int(chain_stats.get("funded_txo_count", 0))
    spent_cnt = int(chain_stats.get("spent_txo_count", 0))
    balance_btc = round(max(funded_sats - spent_sats, 0) / 1e8, 8)

    evidence = [
        f"Address script format: {script_type}",
        f"Confirmed on-chain outputs received: {funded_cnt}; outputs spent: {spent_cnt}",
        f"Confirmed balance: {balance_btc:.8f} BTC",
    ]

    if key_in_output:
        exposed = True
        if balance_btc > 0:
            level = "high_pubkey_exposed"
            score = 85
            summary = (
                "Taproot (P2TR) embeds a 32-byte x-only secp256k1 public key directly inside the "
                "output script. Funds here have long-term public-key exposure even before spending."
            )
            recs = [
                "Understand that BIP-341 Taproot key-path outputs expose a tweaked public key on-chain.",
                "For cold storage prioritizing hash-hiding today, consider non-reused Native SegWit (bc1q / P2WPKH).",
                "Track Bitcoin BIP 360 (Pay-to-Merkle-Root) and future post-quantum opcode soft forks.",
            ]
        elif funded_cnt > 0:
            level = "empty_reused"
            score = 20
            summary = (
                "Taproot address currently holds 0 BTC, though its output script exposed a tweaked "
                "public key when funded."
            )
            recs = ["Do not reuse old addresses; generate a fresh address for future deposits."]
        else:
            level = "empty_unused"
            score = 15
            summary = (
                "Unused Taproot address with 0 confirmed BTC. Note that once funded, P2TR outputs "
                "place a tweaked secp256k1 public key directly on-chain."
            )
            recs = ["If minimizing long-exposure pubkeys, prefer fresh P2WPKH (bc1q) outputs."]
        evidence.append("P2TR outputs reveal a tweaked secp256k1 public key directly in scriptPubKey.")
    elif spent_cnt > 0 and balance_btc > 0:
        exposed = True
        level = "high_pubkey_exposed"
        score = 90
        summary = (
            "Address reuse detected with active balance: prior spending revealed the raw secp256k1 "
            "public key on-chain, and remaining BTC is still locked to that exposed key."
        )
        evidence.append(
            f"{spent_cnt} spent output(s) already published the raw public key in input witness/scriptSig."
        )
        recs = [
            "Stop reusing this address for new deposits immediately.",
            "Sweep remaining funds to a brand-new, never-spent Native SegWit (bc1q) address.",
            "Enable HD wallet change-address rotation so keys are never reused after spending.",
        ]
    elif spent_cnt == 0 and balance_btc > 0:
        exposed = False
        level = "hash_protected"
        score = 25
        summary = (
            "Hash-protected against long-exposure quantum attacks: this address has never spent, "
            "so only a 20/32-byte hash of its key/script is visible on-chain."
        )
        evidence.append("0 outgoing spends — raw secp256k1 public key has not been published on-chain.")
        recs = [
            "Keep this address receive-only until you intend to sweep the full balance.",
            "When you eventually spend, move the entire balance to a fresh unused address (avoid partial reuse).",
        ]
    elif spent_cnt > 0 and balance_btc == 0:
        exposed = True
        level = "empty_reused"
        score = 15
        summary = (
            "Public key was revealed by earlier spending, but confirmed balance is currently 0 BTC."
        )
        evidence.append("Raw public key was exposed on-chain during prior spend(s); current balance is 0.")
        recs = ["Never send new funds back to this spent address; generate a fresh address instead."]
    else:
        exposed = False
        level = "empty_unused"
        score = 10
        summary = "Fresh, unused Bitcoin address with no on-chain history and no exposed public key."
        evidence.append("No confirmed transactions observed on mainnet.")
        recs = ["Use each Bitcoin address once; avoid reusing it after spending."]

    return AddressScanResult(
        chain="bitcoin",
        address=address,
        address_type=script_type,
        exposure_level=level,
        exposure_score=score,
        pubkey_exposed_on_chain=exposed,
        balance_native=balance_btc,
        balance_unit="BTC",
        outgoing_tx_count=spent_cnt,
        incoming_tx_count=funded_cnt,
        data_source=data_source,
        checked_at_utc=datetime.now(UTC).isoformat(),
        summary=summary,
        technical_evidence=evidence,
        recommendations=recs,
        caveat=CAVEAT,
    )


def evaluate_ethereum_state(
    address: str, code_hex: str, nonce: int, balance_wei: int, data_source: str
) -> AddressScanResult:
    balance_eth = round(balance_wei / 1e18, 6)
    code_clean = (code_hex or "0x").lower()
    is_eip7702 = code_clean.startswith("0xef0100")
    is_contract = code_clean not in ("0x", "0x0", "") and not is_eip7702

    evidence = [
        f"Confirmed ETH balance: {balance_eth:.6f} ETH",
        f"Outgoing transaction nonce: {nonce}",
        f"Bytecode status: {'EIP-7702 delegated EOA' if is_eip7702 else ('Smart contract (' + str((len(code_clean) - 2) // 2) + ' bytes)' if is_contract else 'Externally Owned Account (EOA)')}",
    ]

    if is_eip7702:
        exposed = True
        level = "high_pubkey_exposed"
        score = 80
        addr_type = "EIP-7702 Delegated EOA"
        summary = (
            "This EOA uses EIP-7702 delegation. While it can execute smart-wallet logic, its root "
            "authority still depends on an ECDSA secp256k1 key exposed by signing."
        )
        evidence.append("EIP-7702 bytecode prefix 0xef0100 detected; root ECDSA key remains classical.")
        recs = [
            "Remember that EIP-7702 alone does not make an EOA post-quantum safe.",
            "Track Ethereum native post-quantum account abstraction upgrades.",
        ]
    elif is_contract:
        exposed = False
        level = "smart_contract_dependent"
        score = 45
        addr_type = "Smart Contract / Smart Account"
        summary = (
            "Smart contracts do not have a native EOA secp256k1 private key. Quantum exposure "
            "depends on the contract's admin/signer verification logic and Ethereum consensus."
        )
        evidence.append("No native EOA signature key; check owner/signer EOAs or ERC-4337 validator logic.")
        recs = [
            "Audit whether admin/owner keys controlling this contract are exposed EOAs.",
            "For smart accounts (ERC-4337), verify whether signature verifiers can be upgraded to PQ schemes.",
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
        evidence.append(f"Nonce is {nonce} (>0), so signed transactions already expose the raw public key.")
        recs = [
            "For long-term cold storage, consider separating receive-only storage accounts (nonce 0) from active spending accounts.",
            "Watch for Ethereum native Account Abstraction / PQ signature migration tools.",
        ]
    elif nonce > 0 and balance_eth == 0:
        exposed = True
        level = "empty_reused"
        score = 35
        addr_type = "Externally Owned Account (EOA)"
        summary = (
            "This EOA has sent outgoing transactions (exposing its secp256k1 public key), though its "
            "native ETH balance is currently 0. Note: ERC-20 tokens or NFTs could still sit at this address."
        )
        evidence.append("Nonce > 0 exposes public key on-chain; native ETH balance is 0 (tokens not queried).")
        recs = [
            "Check if ERC-20 tokens or NFTs remain on this address; avoid using it for new cold storage.",
        ]
    elif nonce == 0 and balance_eth > 0:
        exposed = False
        level = "hash_protected"
        score = 25
        addr_type = "Receive-Only EOA (Nonce 0)"
        summary = (
            "Hash-protected until first outgoing transaction: this EOA has never sent a transaction "
            "(nonce 0), so only the last 20 bytes of Keccak-256(pubkey) are visible on-chain."
        )
        evidence.append("Nonce is 0 — raw secp256k1 public key has not been revealed via ecrecover.")
        recs = [
            "Keep this address receive-only (nonce 0) if using it as cold storage.",
            "Remember that sending even 1 outgoing transaction permanently reveals the public key.",
        ]
    else:
        exposed = False
        level = "empty_unused"
        score = 10
        addr_type = "Unused EOA"
        summary = "Unused Ethereum address with 0 ETH and 0 outgoing transactions (no exposed public key)."
        evidence.append("Nonce is 0 and ETH balance is 0.")
        recs = ["Good clean address; remember that any outgoing transaction will expose its public key."]

    return AddressScanResult(
        chain="ethereum",
        address=address,
        address_type=addr_type,
        exposure_level=level,
        exposure_score=score,
        pubkey_exposed_on_chain=exposed,
        balance_native=balance_eth,
        balance_unit="ETH",
        outgoing_tx_count=nonce,
        incoming_tx_count=None,
        is_contract=is_contract,
        is_eip7702_delegated=is_eip7702,
        data_source=data_source,
        checked_at_utc=datetime.now(UTC).isoformat(),
        summary=summary,
        technical_evidence=evidence,
        recommendations=recs,
        caveat=CAVEAT,
    )


def fetch_bitcoin_live(address: str) -> tuple[dict[str, Any], str]:
    last_err = "No Bitcoin explorer endpoints configured"
    with httpx.Client(timeout=8.0) as client:
        for base in settings.btc_url_list:
            try:
                r = client.get(f"{base}/address/{address}")
                if r.status_code == 200:
                    host = base.split("//")[-1].split("/")[0]
                    return r.json(), f"Live Bitcoin mainnet ({host})"
                last_err = f"{base} returned HTTP {r.status_code}"
            except httpx.HTTPError as e:
                last_err = str(e)
    raise ScanError(f"Could not reach public Bitcoin API ({last_err}). Try again shortly.", 502)


def fetch_ethereum_live(address: str) -> tuple[str, int, int, str]:
    payload = [
        {"jsonrpc": "2.0", "id": 1, "method": "eth_getCode", "params": [address, "latest"]},
        {
            "jsonrpc": "2.0",
            "id": 2,
            "method": "eth_getTransactionCount",
            "params": [address, "latest"],
        },
        {"jsonrpc": "2.0", "id": 3, "method": "eth_getBalance", "params": [address, "latest"]},
    ]
    last_err = "No Ethereum RPC endpoints configured"
    with httpx.Client(timeout=8.0) as client:
        for url in settings.eth_url_list:
            try:
                r = client.post(url, json=payload)
                if r.status_code != 200:
                    last_err = f"HTTP {r.status_code}"
                    continue
                body = r.json()
                if isinstance(body, list) and len(body) == 3 and all("result" in x for x in body):
                    by_id = {x["id"]: x["result"] for x in body}
                    code_hex = str(by_id[1])
                    nonce = int(by_id[2], 16)
                    balance_wei = int(by_id[3], 16)
                    host = url.split("//")[-1].split("/")[0]
                    return code_hex, nonce, balance_wei, f"Live Ethereum mainnet RPC ({host})"
                last_err = "Unexpected JSON-RPC response"
            except (httpx.HTTPError, ValueError, KeyError) as e:
                last_err = str(e)
    raise ScanError(f"Could not reach public Ethereum RPC ({last_err}). Try again shortly.", 502)


def scan_address(address: str, chain: str = "auto") -> AddressScanResult:
    resolved_chain, clean_addr = detect_chain(address, chain)
    if resolved_chain == "bitcoin":
        stats, source = fetch_bitcoin_live(clean_addr)
        return evaluate_bitcoin_stats(clean_addr, stats, source)
    code_hex, nonce, balance_wei, source = fetch_ethereum_live(clean_addr)
    return evaluate_ethereum_state(clean_addr, code_hex, nonce, balance_wei, source)
