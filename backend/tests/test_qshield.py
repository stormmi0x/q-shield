from fastapi.testclient import TestClient

from app.main import app
from app.services import scanner

client = TestClient(app)


def test_health_and_samples():
    h = client.get("/api/v1/health").json()
    assert h["status"] == "ok" and h["read_only_mode"] is True
    samples = client.get("/api/v1/scanner/samples").json()
    assert len(samples) == 4


def test_rejects_private_keys_and_seeds():
    # Seed phrase
    r1 = client.post(
        "/api/v1/scanner/analyze",
        json={"address": "abandon abandon abandon abandon abandon abandon"},
    )
    assert r1.status_code == 400 and "seed" in r1.json()["detail"].lower()
    # 64-hex private key
    r2 = client.post("/api/v1/scanner/analyze", json={"address": "0x" + "ab" * 32})
    assert r2.status_code == 400 and "private key" in r2.json()["detail"].lower()
    # WIF private key shape
    r3 = client.post(
        "/api/v1/scanner/analyze",
        json={"address": "5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ"},
    )
    assert r3.status_code == 400 and "private key" in r3.json()["detail"].lower()


def test_bitcoin_exposure_rules():
    # Fresh unspent P2WPKH -> hash_protected
    fresh = scanner.evaluate_bitcoin_stats(
        "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
        {"chain_stats": {"funded_txo_sum": 500_000_000, "spent_txo_sum": 0, "funded_txo_count": 1, "spent_txo_count": 0}},
        "test",
    )
    assert fresh.exposure_level == "hash_protected"
    assert fresh.pubkey_exposed_on_chain is False
    assert fresh.balance_native == 5.0

    # Reused P2PKH with balance -> high_pubkey_exposed
    reused = scanner.evaluate_bitcoin_stats(
        "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa",
        {"chain_stats": {"funded_txo_sum": 200_000_000, "spent_txo_sum": 100_000_000, "funded_txo_count": 2, "spent_txo_count": 1}},
        "test",
    )
    assert reused.exposure_level == "high_pubkey_exposed"
    assert reused.pubkey_exposed_on_chain is True

    # Taproot P2TR with balance even before spend -> high_pubkey_exposed
    taproot = scanner.evaluate_bitcoin_stats(
        "bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr",
        {"chain_stats": {"funded_txo_sum": 100_000_000, "spent_txo_sum": 0, "funded_txo_count": 1, "spent_txo_count": 0}},
        "test",
    )
    assert taproot.exposure_level == "high_pubkey_exposed"
    assert taproot.pubkey_exposed_on_chain is True


def test_ethereum_exposure_rules():
    addr = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"
    active_eoa = scanner.evaluate_ethereum_state(addr, "0x", 42, int(2.5e18), "test")
    assert active_eoa.exposure_level == "high_pubkey_exposed"
    assert active_eoa.pubkey_exposed_on_chain is True

    receive_only = scanner.evaluate_ethereum_state(addr, "0x", 0, int(10e18), "test")
    assert receive_only.exposure_level == "hash_protected"
    assert receive_only.pubkey_exposed_on_chain is False

    eip7702 = scanner.evaluate_ethereum_state(addr, "0xef0100" + "11" * 20, 1, int(1e18), "test")
    assert eip7702.is_eip7702_delegated is True
    assert eip7702.exposure_level == "high_pubkey_exposed"

    contract = scanner.evaluate_ethereum_state(addr, "0x6080604052", 1, int(5e18), "test")
    assert contract.is_contract is True
    assert contract.exposure_level == "smart_contract_dependent"


def test_simulator_math_and_controls():
    base = client.post(
        "/api/v1/simulator/run",
        json={"chain": "bitcoin", "algorithm": "ml-dsa-44", "hybrid_mode": False, "compression_discount_pct": 0},
    ).json()
    hybrid = client.post(
        "/api/v1/simulator/run",
        json={"chain": "bitcoin", "algorithm": "ml-dsa-44", "hybrid_mode": True, "compression_discount_pct": 0},
    ).json()
    compressed = client.post(
        "/api/v1/simulator/run",
        json={"chain": "bitcoin", "algorithm": "ml-dsa-44", "hybrid_mode": False, "compression_discount_pct": 50},
    ).json()
    assert base["tx_size_multiplier"] > 10.0
    assert hybrid["projected_tx_bytes"] > base["projected_tx_bytes"]
    assert compressed["projected_tx_bytes"] < base["projected_tx_bytes"]
    assert len(base["all_algorithms"]) == 5


def test_crypto_lab_and_reports():
    sig = client.post("/api/v1/lab/sign", json={"algorithm": "ml-dsa-44", "tamper_message": False}).json()
    assert sig["verified"] is True and sig["signature_bytes"] == 2420
    tampered = client.post("/api/v1/lab/sign", json={"algorithm": "ml-dsa-44", "tamper_message": True}).json()
    assert tampered["verified"] is False
    kem = client.post("/api/v1/lab/kem", json={"algorithm": "ml-kem-768"}).json()
    assert kem["secrets_match"] is True and kem["is_signature_scheme"] is False
    assert client.post("/api/v1/lab/sign", json={"algorithm": "ml-kem-768"}).status_code == 400

    bench = client.post(
        "/api/v1/lab/benchmark",
        json={"algorithms": ["ed25519", "ml-dsa-44", "ml-kem-768"], "iterations": 2},
    )
    assert bench.status_code == 200 and len(bench.json()["results"]) == 3

    sim = client.post(
        "/api/v1/simulator/run", json={"chain": "ethereum", "algorithm": "ml-dsa-65"}
    ).json()
    scan = scanner.evaluate_ethereum_state(
        "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", "0x", 5, int(1e18), "test"
    ).model_dump()
    pdf = client.post("/api/v1/reports/pdf", json={"scan": scan, "simulation": sim})
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF-")
    csv_res = client.post("/api/v1/reports/csv", json={"scan": scan, "simulation": sim})
    assert csv_res.status_code == 200 and "high_pubkey_exposed" in csv_res.text
