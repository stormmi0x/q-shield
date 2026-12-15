"""Cryptographic address checksum validators: Base58Check, Bech32/Bech32m, and EIP-55 Keccak-256."""

from __future__ import annotations

import hashlib

_B58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
_B58_MAP = {c: i for i, c in enumerate(_B58_ALPHABET)}

_BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"
_BECH32_GEN = (0x3B6A57B2, 0x26508E6D, 0x1EA119FA, 0x3D4233DD, 0x2A1462B3)
_BECH32_CONST = 1
_BECH32M_CONST = 0x2BC830A3


def verify_base58check(address: str) -> bool:
    """Verify Bitcoin legacy Base58Check (P2PKH 1... / P2SH 3...) SHA-256d checksum."""
    num = 0
    for ch in address:
        val = _B58_MAP.get(ch)
        if val is None:
            return False
        num = num * 58 + val
    raw = num.to_bytes(25, "big") if num.bit_length() <= 200 else None
    if raw is None:
        return False
    # Preserve leading zero bytes encoded as '1'
    leading_ones = len(address) - len(address.lstrip("1"))
    if raw[:leading_ones] != b"\x00" * leading_ones:
        return False
    payload, checksum = raw[:-4], raw[-4:]
    expected = hashlib.sha256(hashlib.sha256(payload).digest()).digest()[:4]
    return checksum == expected and payload[0] in (0x00, 0x05)


def _bech32_polymod(values: list[int]) -> int:
    chk = 1
    for v in values:
        top = chk >> 25
        chk = ((chk & 0x1FFFFFF) << 5) ^ v
        for i in range(5):
            if (top >> i) & 1:
                chk ^= _BECH32_GEN[i]
    return chk


def _bech32_hrp_expand(hrp: str) -> list[int]:
    return [ord(x) >> 5 for x in hrp] + [0] + [ord(x) & 31 for x in hrp]


def verify_bech32_btc(address: str) -> tuple[bool, int | None]:
    """Verify BIP-173 (Bech32, v0) and BIP-350 (Bech32m, v1+) checksums. Returns (valid, witness_ver)."""
    if address != address.lower() and address != address.upper():
        return False, None
    addr = address.lower()
    pos = addr.rfind("1")
    if pos < 1 or pos + 7 > len(addr) or len(addr) > 90:
        return False, None
    hrp, data_part = addr[:pos], addr[pos + 1 :]
    if hrp != "bc":
        return False, None
    data = []
    for ch in data_part:
        idx = _BECH32_CHARSET.find(ch)
        if idx == -1:
            return False, None
        data.append(idx)
    polymod = _bech32_polymod(_bech32_hrp_expand(hrp) + data)
    witver = data[0]
    if witver == 0 and polymod == _BECH32_CONST:
        return True, 0
    if 1 <= witver <= 16 and polymod == _BECH32M_CONST:
        return True, witver
    return False, None


# Pure-Python Keccak-256 (Ethereum original padding 0x01, NOT NIST SHA3 0x06) for EIP-55
_RC = (
    0x0000000000000001, 0x0000000000008082, 0x800000000000808A, 0x8000000080008000,
    0x000000000000808B, 0x0000000080000001, 0x8000000080008081, 0x8000000000008009,
    0x000000000000008A, 0x0000000000000088, 0x0000000080008009, 0x000000008000000A,
    0x000000008000808B, 0x800000000000008B, 0x8000000000008089, 0x8000000000008003,
    0x8000000000008002, 0x8000000000000080, 0x000000000000800A, 0x800000008000000A,
    0x8000000080008081, 0x8000000000008080, 0x0000000080000001, 0x8000000080008008,
)
_ROT = (
    (0, 36, 3, 41, 18), (1, 44, 10, 45, 2), (62, 6, 43, 15, 61),
    (28, 55, 25, 21, 56), (27, 20, 39, 8, 14),
)
_M64 = (1 << 64) - 1


def _rot64(x: int, n: int) -> int:
    return ((x << n) | (x >> (64 - n))) & _M64


def keccak256(data: bytes) -> bytes:
    rate = 136  # 1088 bits for Keccak-256
    padded = bytearray(data)
    padded.append(0x01)
    while len(padded) % rate != rate - 1:
        padded.append(0x00)
    padded.append(0x80)
    state = [0] * 25
    for off in range(0, len(padded), rate):
        for i in range(rate // 8):
            lane = int.from_bytes(padded[off + i * 8 : off + (i + 1) * 8], "little")
            state[i] ^= lane
        for rc in _RC:
            c = [state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20] for x in range(5)]
            d = [c[(x - 1) % 5] ^ _rot64(c[(x + 1) % 5], 1) for x in range(5)]
            state = [state[x + 5 * y] ^ d[x] for y in range(5) for x in range(5)]
            b = [0] * 25
            for x in range(5):
                for y in range(5):
                    b[y + 5 * ((2 * x + 3 * y) % 5)] = _rot64(state[x + 5 * y], _ROT[x][y])
            state = [b[x + 5 * y] ^ ((~b[((x + 1) % 5) + 5 * y] & _M64) & b[((x + 2) % 5) + 5 * y]) for y in range(5) for x in range(5)]
            state[0] ^= rc
    return b"".join(state[i].to_bytes(8, "little") for i in range(4))


def to_eip55(address: str) -> str:
    body = address[2:].lower()
    h = keccak256(body.encode("ascii")).hex()
    return "0x" + "".join(c.upper() if int(h[i], 16) >= 8 else c for i, c in enumerate(body))


def check_eip55(address: str) -> str:
    """Return 'valid_checksum', 'not_checksummed', or 'invalid_checksum'."""
    body = address[2:]
    if body == body.lower() or body == body.upper():
        return "not_checksummed"
    return "valid_checksum" if address == to_eip55(address) else "invalid_checksum"
