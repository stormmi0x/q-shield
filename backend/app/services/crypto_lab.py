"""Disposable educational Cryptography Lab powered by cryptography (OpenSSL/Rust)."""

from __future__ import annotations

import time
from collections.abc import Callable
from dataclasses import dataclass

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, ed25519, mldsa, mlkem
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

PREVIEW = 20


class LabError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


@dataclass
class _SigInst:
    pub: bytes
    sign: Callable[[bytes], bytes]
    verify: Callable[[bytes, bytes], bool]


@dataclass
class _KemInst:
    pub: bytes
    encap: Callable[[], tuple[bytes, bytes]]
    decap: Callable[[bytes], bytes]


@dataclass
class _Spec:
    id: str
    name: str
    kind: str
    standard: str
    pq: bool
    pk: int
    out: int
    note: str
    make: Callable[[], _SigInst | _KemInst]


def _raw(pub) -> bytes:
    return pub.public_bytes(Encoding.Raw, PublicFormat.Raw)


def _wrap_sig(priv, pub_bytes: bytes, sign_fn, verify_fn) -> _SigInst:
    pub = priv.public_key()

    def verify(sig: bytes, msg: bytes) -> bool:
        try:
            verify_fn(pub, sig, msg)
            return True
        except InvalidSignature:
            return False

    return _SigInst(pub_bytes, lambda m: sign_fn(priv, m), verify)


def _mldsa(cls):
    def make() -> _SigInst:
        k = cls.generate()
        return _wrap_sig(k, _raw(k.public_key()), lambda a, m: a.sign(m), lambda p, s, m: p.verify(s, m))
    return make


def _mlkem(cls):
    def make() -> _KemInst:
        k = cls.generate()
        p = k.public_key()
        return _KemInst(_raw(p), lambda: p.encapsulate(), k.decapsulate)
    return make


def _ed25519() -> _SigInst:
    k = ed25519.Ed25519PrivateKey.generate()
    return _wrap_sig(k, _raw(k.public_key()), lambda a, m: a.sign(m), lambda p, s, m: p.verify(s, m))


def _ecdsa_k1() -> _SigInst:
    k = ec.generate_private_key(ec.SECP256K1())
    pb = k.public_key().public_bytes(Encoding.X962, PublicFormat.CompressedPoint)
    return _wrap_sig(
        k, pb,
        lambda a, m: a.sign(m, ec.ECDSA(hashes.SHA256())),
        lambda p, s, m: p.verify(s, m, ec.ECDSA(hashes.SHA256())),
    )


SPECS: dict[str, _Spec] = {
    s.id: s
    for s in [
        _Spec("ml-dsa-44", "ML-DSA-44", "signature", "NIST FIPS 204", True, 1312, 2420,
              "NIST Level 2 lattice signature.", _mldsa(mldsa.MLDSA44PrivateKey)),
        _Spec("ml-dsa-65", "ML-DSA-65", "signature", "NIST FIPS 204", True, 1952, 3309,
              "NIST Level 3 lattice signature.", _mldsa(mldsa.MLDSA65PrivateKey)),
        _Spec("ml-dsa-87", "ML-DSA-87", "signature", "NIST FIPS 204", True, 2592, 4627,
              "NIST Level 5 lattice signature.", _mldsa(mldsa.MLDSA87PrivateKey)),
        _Spec("ed25519", "Ed25519", "signature", "RFC 8032", False, 32, 64,
              "Classical elliptic-curve signature (Solana, Cardano, NEAR, Algorand).", _ed25519),
        _Spec("ecdsa-secp256k1", "ECDSA (secp256k1)", "signature", "SEC 2", False, 33, 64,
              "Classical elliptic-curve signature (Bitcoin, Ethereum).", _ecdsa_k1),
        _Spec("ml-kem-768", "ML-KEM-768", "kem", "NIST FIPS 203", True, 1184, 1088,
              "Key establishment ONLY — NOT a digital signature scheme.", _mlkem(mlkem.MLKEM768PrivateKey)),
        _Spec("ml-kem-1024", "ML-KEM-1024", "kem", "NIST FIPS 203", True, 1568, 1568,
              "Key establishment ONLY — NOT a digital signature scheme.", _mlkem(mlkem.MLKEM1024PrivateKey)),
    ]
}


def _ms(t0: float) -> float:
    return round((time.perf_counter() - t0) * 1000.0, 3)


def _hex(b: bytes) -> str:
    return b[:PREVIEW].hex() + ("..." if len(b) > PREVIEW else "")


def list_algorithms() -> list[dict]:
    return [
        {
            "id": s.id,
            "name": s.name,
            "kind": s.kind,
            "standard": s.standard,
            "is_post_quantum": s.pq,
            "public_key_bytes_spec": s.pk,
            "sig_or_ct_bytes_spec": s.out,
            "note": s.note,
        }
        for s in SPECS.values()
    ]


def run_sign(algorithm: str, message: str, tamper: bool) -> dict:
    spec = SPECS.get(algorithm)
    if spec is None:
        raise LabError(f"Unknown algorithm: {algorithm}", 404)
    if spec.kind != "signature":
        raise LabError(f"{spec.name} is a KEM (key establishment), not a signature scheme.", 400)
    msg = message.encode()
    t0 = time.perf_counter()
    inst = spec.make()
    assert isinstance(inst, _SigInst)
    kg = _ms(t0)
    t0 = time.perf_counter()
    sig = inst.sign(msg)
    sg = _ms(t0)
    t0 = time.perf_counter()
    ok = inst.verify(sig, msg + b" (tampered)" if tamper else msg)
    vf = _ms(t0)
    return {
        "algorithm": spec.id,
        "disposable_educational_only": True,
        "public_key_bytes": len(inst.pub),
        "signature_bytes": len(sig),
        "public_key_preview_hex": _hex(inst.pub),
        "signature_preview_hex": _hex(sig),
        "verified": ok,
        "tamper_tested": tamper,
        "keygen_ms": kg,
        "sign_ms": sg,
        "verify_ms": vf,
        "note": "Tampered message rejected as expected." if tamper else "Signature verified cleanly.",
    }


def run_kem(algorithm: str) -> dict:
    spec = SPECS.get(algorithm)
    if spec is None:
        raise LabError(f"Unknown algorithm: {algorithm}", 404)
    if spec.kind != "kem":
        raise LabError(f"{spec.name} is a signature scheme, not a KEM.", 400)
    t0 = time.perf_counter()
    inst = spec.make()
    assert isinstance(inst, _KemInst)
    kg = _ms(t0)
    t0 = time.perf_counter()
    ss1, ct = inst.encap()
    enc = _ms(t0)
    t0 = time.perf_counter()
    ss2 = inst.decap(ct)
    dec = _ms(t0)
    return {
        "algorithm": spec.id,
        "disposable_educational_only": True,
        "is_signature_scheme": False,
        "public_key_bytes": len(inst.pub),
        "ciphertext_bytes": len(ct),
        "shared_secret_bytes": len(ss1),
        "public_key_preview_hex": _hex(inst.pub),
        "ciphertext_preview_hex": _hex(ct),
        "shared_secret_preview_hex": _hex(ss1),
        "secrets_match": ss1 == ss2,
        "keygen_ms": kg,
        "encapsulate_ms": enc,
        "decapsulate_ms": dec,
        "note": "ML-KEM establishes a shared secret. It does not sign blockchain transactions.",
    }


def run_benchmark(algorithms: list[str], iterations: int) -> dict:
    rows = []
    for aid in algorithms:
        spec = SPECS.get(aid)
        if spec is None:
            raise LabError(f"Unknown algorithm: {aid}", 404)
        kg = o1 = o2 = 0.0
        pk = out = 0
        for _ in range(iterations):
            t0 = time.perf_counter()
            inst = spec.make()
            kg += _ms(t0)
            pk = len(inst.pub)
            if isinstance(inst, _SigInst):
                t0 = time.perf_counter()
                sig = inst.sign(b"postqscan benchmark")
                o1 += _ms(t0)
                t0 = time.perf_counter()
                inst.verify(sig, b"postqscan benchmark")
                o2 += _ms(t0)
                out = len(sig)
            else:
                t0 = time.perf_counter()
                _, ct = inst.encap()
                o1 += _ms(t0)
                t0 = time.perf_counter()
                inst.decap(ct)
                o2 += _ms(t0)
                out = len(ct)
        rows.append(
            {
                "algorithm": spec.id,
                "name": spec.name,
                "kind": spec.kind,
                "is_post_quantum": spec.pq,
                "iterations": iterations,
                "avg_keygen_ms": round(kg / iterations, 3),
                "avg_op1_ms": round(o1 / iterations, 3),
                "avg_op2_ms": round(o2 / iterations, 3),
                "public_key_bytes": pk,
                "sig_or_ct_bytes": out,
            }
        )
    return {"disposable_educational_only": True, "results": rows}
