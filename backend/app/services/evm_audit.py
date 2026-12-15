"""Real EVM bytecode classical-cryptography precompile scanner, EIP-7702 & EIP-1967 proxy decoder,
and Gnosis Safe owner detector.
"""

from __future__ import annotations

from dataclasses import dataclass

# EIP-1967 standard implementation storage slot: keccak256("eip1967.proxy.implementation") - 1
EIP1967_IMPL_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc"
# Gnosis Safe getOwners() selector: keccak256("getOwners()")[:4]
SAFE_GET_OWNERS_SELECTOR = "0xa0e67e2b"

PRECOMPILES: dict[int, tuple[str, str]] = {
    0x01: ("ecrecover (0x01)", "ECDSA secp256k1 signature recovery — vulnerable to Shor's algorithm"),
    0x06: ("ecAdd / BN254 (0x06)", "alt_bn128 elliptic curve addition — vulnerable to Shor's algorithm"),
    0x07: ("ecMul / BN254 (0x07)", "alt_bn128 scalar multiplication — vulnerable to Shor's algorithm"),
    0x08: ("ecPairing / BN254 (0x08)", "alt_bn128 pairing check (Groth16/PLONK) — vulnerable to Shor's algorithm"),
    0x0A: ("pointEvaluation / KZG (0x0a)", "EIP-4844 KZG polynomial commitment — vulnerable to Shor's algorithm"),
    0x0B: ("BLS12-381 G1Add (0x0b)", "EIP-2537 BLS12-381 curve — vulnerable to Shor's algorithm"),
    0x0F: ("BLS12-381 Pairing (0x0f)", "EIP-2537 BLS12-381 pairing — vulnerable to Shor's algorithm"),
}

_CALL_OPCODES = {0xF1, 0xFA, 0xF2, 0xF4}  # CALL, STATICCALL, CALLCODE, DELEGATECALL


@dataclass
class PrecompileFinding:
    address_hex: str
    name: str
    quantum_note: str


def decode_eip7702_target(code_hex: str) -> str | None:
    """If bytecode is an EIP-7702 delegation indicator (0xef0100 + 20 bytes), return target address."""
    clean = (code_hex or "").lower()
    if clean.startswith("0xef0100") and len(clean) == 48:
        return "0x" + clean[8:]
    return None


def decode_eip1967_slot(slot_hex: str | None) -> str | None:
    if not slot_hex or not slot_hex.startswith("0x") or len(slot_hex) < 42:
        return None
    tail = slot_hex[-40:].lower()
    if tail == "0" * 40:
        return None
    return "0x" + tail


def decode_abi_address_array(hex_data: str | None) -> list[str]:
    """Decode ABI-encoded address[] (e.g., Gnosis Safe getOwners()). Returns [] if not valid."""
    if not hex_data or not hex_data.startswith("0x"):
        return []
    raw = bytes.fromhex(hex_data[2:])
    if len(raw) < 64:
        return []
    offset = int.from_bytes(raw[0:32], "big")
    if offset != 32 or len(raw) < 64:
        return []
    count = int.from_bytes(raw[32:64], "big")
    if count == 0 or count > 20 or len(raw) < 64 + count * 32:
        return []
    owners: list[str] = []
    for i in range(count):
        word = raw[64 + i * 32 : 64 + (i + 1) * 32]
        if word[:12] != b"\x00" * 12:
            return []
        addr = "0x" + word[12:].hex()
        if addr == "0x" + "0" * 40:
            return []
        owners.append(addr)
    return owners


def scan_bytecode_precompiles(code_hex: str) -> list[PrecompileFinding]:
    """Walk EVM bytecode properly (skipping PUSH immediate bytes) and detect classical crypto precompile calls."""
    if not code_hex or not code_hex.startswith("0x") or len(code_hex) <= 4:
        return []
    try:
        code = bytes.fromhex(code_hex[2:])
    except ValueError:
        return []

    found_addrs: set[int] = set()
    recent_pushed: list[tuple[int, int]] = []  # (instruction_index, value)
    i = 0
    step = 0
    n = len(code)

    while i < n:
        op = code[i]
        step += 1
        if 0x60 <= op <= 0x7F:
            size = op - 0x5F
            imm = code[i + 1 : i + 1 + size]
            if len(imm) == size and size <= 4:
                val = int.from_bytes(imm, "big")
                if val in PRECOMPILES:
                    recent_pushed.append((step, val))
            i += 1 + size
            continue
        if op in _CALL_OPCODES:
            # Check if a small precompile address was pushed within the last 10 instructions
            for push_step, val in recent_pushed:
                if step - push_step <= 10:
                    found_addrs.add(val)
            recent_pushed = [(s, v) for s, v in recent_pushed if step - s <= 10]
        i += 1

    return [
        PrecompileFinding(
            address_hex=f"0x{addr:02x}",
            name=PRECOMPILES[addr][0],
            quantum_note=PRECOMPILES[addr][1],
        )
        for addr in sorted(found_addrs)
    ]
