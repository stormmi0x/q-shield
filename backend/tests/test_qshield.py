from fastapi.testclient import TestClient

from app.api.v1 import routes
from app.core.rate_limit import RateLimiter
from app.main import app
from app.schemas.models import ContractAuditOut, PrecompileFindingOut, SafeOwnerOut
from app.services import checksums, evm_audit, scanner

client = TestClient(app)


def test_health_and_security_headers():
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    assert r.json()["read_only_mode"] is True
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"


def test_cryptographic_checksums():
    # Bitcoin Base58Check
    assert checksums.verify_base58check("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa") is True
    assert checksums.verify_base58check("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb") is False
    # Bitcoin Bech32 (v0) & Bech32m (v1 Taproot)
    assert checksums.verify_bech32_btc("bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4") == (True, 0)
    assert checksums.verify_bech32_btc(
        "bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr"
    ) == (True, 1)
    assert checksums.verify_bech32_btc("bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5")[0] is False
    # Ethereum EIP-55 Keccak-256
    vitalik = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"
    assert checksums.to_eip55(vitalik.lower()) == vitalik
    assert checksums.check_eip55(vitalik) == "valid_checksum"
    assert checksums.check_eip55(vitalik.lower()) == "not_checksummed"
    assert checksums.check_eip55("0xd8da6BF26964aF9D7eEd9e03E53415D37aA96045") == "invalid_checksum"


def test_rejects_bad_checksums_and_private_keys():
    assert client.post("/api/v1/scanner/analyze", json={"address": "abandon abandon abandon"}).status_code == 400
    assert client.post("/api/v1/scanner/analyze", json={"address": "0x" + "ab" * 32}).status_code == 400
    bad_btc = client.post(
        "/api/v1/scanner/analyze", json={"address": "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb"}
    )
    assert bad_btc.status_code == 400 and "checksum" in bad_btc.json()["detail"].lower()


def test_bitcoin_genesis_p2pk_and_mempool_detection():
    # Genesis address must be flagged high_pubkey_exposed even if Esplora shows 0 P2PKH spends!
    genesis = scanner.evaluate_bitcoin_stats(
        "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa",
        {"chain_stats": {"funded_txo_sum": 5_700_000_000, "spent_txo_sum": 0, "funded_txo_count": 100, "spent_txo_count": 0}},
        "test",
    )
    assert genesis.exposure_level == "high_pubkey_exposed"
    assert genesis.pubkey_exposed_on_chain is True
    assert genesis.exposure_score == 95

    # Unconfirmed mempool spend must immediately flag high_pubkey_exposed
    mempool_spending = scanner.evaluate_bitcoin_stats(
        "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
        {
            "chain_stats": {"funded_txo_sum": 100_000_000, "spent_txo_sum": 0, "funded_txo_count": 1, "spent_txo_count": 0},
            "mempool_stats": {"funded_txo_sum": 0, "spent_txo_sum": 50_000_000, "funded_txo_count": 0, "spent_txo_count": 1},
        },
        "test",
    )
    assert mempool_spending.exposure_level == "high_pubkey_exposed"
    assert mempool_spending.mempool_outgoing_count == 1


def test_evm_bytecode_precompile_and_proxy_decoders():
    # Real pattern: PUSH1 0x01; PUSH1 0x00; STATICCALL (0xfa) -> detects ecrecover (0x01)
    hits = evm_audit.scan_bytecode_precompiles("0x60016000fa")
    assert [h.address_hex for h in hits] == ["0x01"]

    # False-positive guard: 0x01 inside a PUSH32 data literal followed by STATICCALL must NOT trigger
    false_pos = evm_audit.scan_bytecode_precompiles("0x7f" + "01" * 32 + "fa")
    assert false_pos == []

    # EIP-7702 delegate target decoding
    target = evm_audit.decode_eip7702_target("0xef0100" + "11" * 20)
    assert target == "0x" + "11" * 20

    # EIP-1967 proxy slot decoding
    assert evm_audit.decode_eip1967_slot("0x" + "00" * 12 + "aa" * 20) == "0x" + "aa" * 20
    assert evm_audit.decode_eip1967_slot("0x" + "00" * 32) is None

    # Gnosis Safe ABI address[] decoding
    abi = "0x" + (32).to_bytes(32, "big").hex() + (1).to_bytes(32, "big").hex() + ("00" * 12 + "22" * 20)
    assert evm_audit.decode_abi_address_array(abi) == ["0x" + "22" * 20]

    # Contract audit propagates into Ethereum scan evaluation
    audit = ContractAuditOut(
        bytecode_bytes=2000,
        classical_precompiles=[PrecompileFindingOut(address_hex="0x01", name="ecrecover (0x01)", quantum_note="Shor")],
        safe_owners=[SafeOwnerOut(address="0x" + "22" * 20, nonce=3, pubkey_exposed=True)],
    )
    res = scanner.evaluate_ethereum_state(
        "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", "0x6080604052", 1, 10**18, "test", "valid_checksum", audit
    )
    assert res.address_type == "Gnosis Safe Multisig"
    assert res.pubkey_exposed_on_chain is True
    assert res.exposure_score == 65


def test_simulator_real_protocol_physics():
    # Solana MTU cliff must fire for ML-DSA-44 (>1232 bytes)
    sol = client.post("/api/v1/simulator/run", json={"chain": "solana", "algorithm": "ml-dsa-44"}).json()
    assert sol["exceeds_packet_mtu"] is True
    assert any("1,232" in w for w in sol["protocol_warnings"])

    # Ethereum pure EVM verifier must drop TPS drastically vs native precompile
    eth_pre = client.post(
        "/api/v1/simulator/run",
        json={"chain": "ethereum", "algorithm": "ml-dsa-44", "eth_native_precompile": True},
    ).json()
    eth_evm = client.post(
        "/api/v1/simulator/run",
        json={"chain": "ethereum", "algorithm": "ml-dsa-44", "eth_native_precompile": False},
    ).json()
    assert eth_evm["projected_effective_tps"] < eth_pre["projected_effective_tps"]


def test_merged_research_hub_lab_and_server_reports():
    chains = client.get("/api/v1/chains").json()
    assert len(chains) == 8
    cmp = client.get("/api/v1/chains/compare?networks=bitcoin,ethereum,qrl").json()
    assert len(cmp["networks"]) == 3
    assert len(client.get("/api/v1/library").json()) == 5

    # Server-verified simulator PDF & CSV
    pdf = client.get("/api/v1/reports/simulator/pdf?chain=bitcoin&algorithm=ml-dsa-44")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF-")
    csv_r = client.get("/api/v1/reports/chains/csv?networks=bitcoin,qrl")
    assert csv_r.status_code == 200 and "Bitcoin" in csv_r.text

    # Real crypto lab
    routes.BENCH_LIMITER.reset()
    sig = client.post("/api/v1/lab/sign", json={"algorithm": "ml-dsa-44"}).json()
    assert sig["verified"] is True and sig["signature_bytes"] == 2420
    kem = client.post("/api/v1/lab/kem", json={"algorithm": "ml-kem-768"}).json()
    assert kem["secrets_match"] is True and kem["is_signature_scheme"] is False


def test_rate_limiter_enforces_429():
    rl = RateLimiter(max_requests=2, window_seconds=60)
    rl.check("1.2.3.4")
    rl.check("1.2.3.4")
    try:
        rl.check("1.2.3.4")
        raise AssertionError("Expected 429 HTTPException")
    except Exception as e:
        assert getattr(e, "status_code", None) == 429
