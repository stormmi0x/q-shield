# Q-Shield — Unified Post-Quantum Blockchain Security Platform

**Q-Shield** combines live on-chain quantum public-key & EVM smart-contract auditing, batch DAO treasury scanning, protocol-aware PQC block-size/gas/MTU simulation, live NIST post-quantum cryptography execution (`ML-DSA`, `ML-KEM`), and an evidence-cited 8-chain readiness hub into one focused open-source tool.

> **Independent repository:** Lives at `/home/abin/Q-Shield` (`abinSTORM/q-shield`, ports `3002` / `8002`) — completely separate from RobinShield.
>
> **Strict read-only safety:** Never asks for private keys or seed phrases (actively blocked), never connects to wallets, and never broadcasts transactions.

## Modules

1. **Address & Contract Scanner (`/`)** — Live read-only Bitcoin & Ethereum mainnet checks:
   - **Bitcoin:** Base58Check / Bech32 / Bech32m checksum validation, P2PK / Genesis block #0 exposure detection, Taproot P2TR detection, address reuse detection, and unconfirmed `mempool_stats` outgoing spend detection.
   - **Ethereum:** EIP-55 Keccak-256 checksum validation, EOA nonce exposure, **EIP-7702 delegate target decoding (`0xef0100...`)**, **EIP-1967 proxy resolution**, **EVM bytecode classical precompile scanner** (`ecrecover 0x01`, `BN254 0x06–0x08`, `KZG 0x0a`, `BLS12-381`), and **Gnosis Safe `getOwners()`** signer exposure checks.
   - **Server-Verified PDF & CSV Reports** (generated server-side from verified scan/simulation parameters).
2. **Batch Treasury Scanner (`/batch`)** — Scan up to 20 Bitcoin/Ethereum addresses concurrently to see total BTC and ETH on exposed public keys vs hash-protected addresses vs smart contracts.
3. **Protocol Impact Simulator (`/simulator`)** — Protocol-aware modeling of **Bitcoin SegWit weight units** (4M WU), **Ethereum EVM gas + EIP-7623 calldata + native precompile vs Solidity verifier gas**, and **Solana's hard 1,232-byte UDP packet MTU cliff**.
4. **8-Chain Readiness & Comparison (`/chains`)** — Evidence-cited 5-layer assessments for Bitcoin, Ethereum, Algorand, Solana, Cardano, Polkadot, NEAR, and QRL, side-by-side comparison (up to 5 chains), and CSV export.
5. **Live Cryptography Lab (`/lab`)** — Real native NIST **FIPS 204 (ML-DSA-44/65/87)** and **FIPS 203 (ML-KEM-768/1024)** alongside classical **Ed25519** and **ECDSA (secp256k1)** using disposable in-memory keys, with tamper tests and live benchmarks.
6. **Research Library (`/library`)** — Beginner-friendly explainers on quantum threats, Shor's algorithm, Grover's algorithm, and NIST PQC standards with primary references.

## Run Locally

```bash
# Backend (FastAPI on port 8002)
cd /home/abin/Q-Shield/backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8002 --reload

# Frontend (Next.js on port 3002)
cd /home/abin/Q-Shield/frontend
npm install
npx next dev -p 3002
```

Open **http://localhost:3002** (API docs: **http://localhost:8002/docs**).

## Tests, Lint & Security Checks
```bash
cd /home/abin/Q-Shield/backend && .venv/bin/ruff check . && .venv/bin/pytest -v
cd /home/abin/Q-Shield/frontend && npm run typecheck && npm run build && npm audit --omit=dev
```
