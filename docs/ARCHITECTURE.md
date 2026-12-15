# Q-Shield Architecture

```
Next.js + TypeScript + Tailwind CSS + Recharts (port 3002)
                        │  Typed REST API (JSON)
                        ▼
        FastAPI + Pydantic v2 (Python, port 8002)
         ├──► Live Bitcoin Exposure Scanner (read-only mempool.space / blockstream.info API)
         ├──► Live Ethereum Exposure Scanner (read-only JSON-RPC: eth_getCode, eth_getTransactionCount, eth_getBalance)
         ├──► PQC Block-Size & TPS Impact Simulator (exact NIST FIPS 204/205 byte math)
         ├──► Disposable-Key Crypto Lab (cryptography OpenSSL/Rust: ML-DSA, ML-KEM, Ed25519, ECDSA)
         └──► Dated PDF & CSV Report Exporter (fpdf2 + csv)
```

## Security & Accuracy Boundaries
- **Read-only only:** Accepts public addresses only; rejects private keys/seed inputs and never broadcasts transactions.
- **No false certainty:** Exposure ratings describe *observed on-chain public-key exposure* (whether a raw elliptic-curve public key is already visible on-chain), never a prediction of when a quantum computer will exist.
- **Offline testability:** All external HTTP/RPC calls live behind clean service interfaces so unit tests run 100% offline with deterministic fixtures while live scans verify real mainnet state.
