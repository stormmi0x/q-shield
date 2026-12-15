# Q-Shield — On-Chain Quantum Exposure Scanner & PQC Impact Simulator

**Q-Shield** is a read-only blockchain security tool that checks **real, live Bitcoin and Ethereum addresses** for on-chain quantum public-key exposure, simulates what happens to blockchain block sizes and throughput under NIST Post-Quantum signatures, lets you run real NIST PQC cryptography (`ML-DSA`, `ML-KEM`) with disposable keys, and exports dated PDF/CSV audit reports.

> **Completely independent project:** Q-Shield lives in `/home/abin/Q-Shield` with its own Git repository (`abinSTORM/q-shield`), dependencies, and ports (Frontend `3002`, Backend `8002`). It is separate from both RobinShield and Q-Chain Explorer.
>
> **Strict read-only safety:** Q-Shield NEVER asks for private keys or seed phrases, NEVER connects to wallets, and NEVER signs or broadcasts blockchain transactions.

## Core Modules

1. **Live Address Quantum Exposure Scanner (`/`)** — Paste any public **Bitcoin** or **Ethereum** address:
   - **Bitcoin:** Identifies script type (`P2PKH`, `P2SH`, `P2WPKH`, `P2WSH`, `P2TR` Taproot) and queries public on-chain transaction history (`mempool.space` / `blockstream.info`) to verify whether the raw `secp256k1` public key is **already exposed on-chain** (Taproot key-path or reused/spent address) vs **hash-protected** (unspent `P2PKH`/`P2WPKH`).
   - **Ethereum:** Queries read-only public JSON-RPC (`eth_getCode`, `eth_getTransactionCount`, `eth_getBalance`) to distinguish **EOAs with outgoing transactions** (raw `secp256k1` public key permanently recoverable via `ecrecover` → **EXPOSED**), **receive-only EOAs** (`nonce = 0` → **HASH_PROTECTED** until first spend), **EIP-7702 delegated EOAs** (`0xef0100...`), and **Smart Contracts / Smart Accounts**.
2. **PQC Block-Size & Throughput Impact Simulator (`/simulator`)** — Models real blockspace, TPS, and node bandwidth impacts when switching **Bitcoin**, **Ethereum**, or **Solana** from classical 64-byte signatures to NIST PQC (`Falcon-512`, `ML-DSA-44/65/87`, `SLH-DSA-128s`), including hybrid mode (Classical + PQ) and witness/aggregation discount sliders.
3. **Cryptography Laboratory (`/lab`)** — Live disposable-key execution of **ML-DSA-44/65/87** (NIST FIPS 204), **ML-KEM-768/1024** (NIST FIPS 203 — key establishment only, not signatures), **Ed25519**, and **ECDSA (secp256k1)** with tamper tests and real timing benchmarks.
4. **Audit Reports (`/reports`)** — Downloadable dated **PDF** and **CSV** reports for scanned addresses and block-size simulations.

## Run Locally

### Backend (FastAPI on port `8002`)
```bash
cd /home/abin/Q-Shield/backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8002 --reload
```
API docs: `http://localhost:8002/docs`

### Frontend (Next.js on port `3002`)
```bash
cd /home/abin/Q-Shield/frontend
npm install
npx next dev -p 3002
```
Web App: `http://localhost:3002`

## Tests & Lint
```bash
cd /home/abin/Q-Shield/backend && .venv/bin/pytest -v && .venv/bin/ruff check .
cd /home/abin/Q-Shield/frontend && npm run typecheck && npm run build
```
