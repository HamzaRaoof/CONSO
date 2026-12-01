# Conso

![Conso](docs/brand/conso-logo-dark-1600x800.png)

A digital data bank. People keep sensitive health data in an anonymous vault and earn CONSO tokens each time a verified organization uses it with their permission. Every use is recorded on-chain.

- **Live app:** https://conso-nu.vercel.app
- **Network:** Avalanche Fuji testnet (C-Chain, chain ID 43113)
- **Demo video (3:35):** [docs/video/conso-demo.mp4](docs/video/conso-demo.mp4)
- **Submission text:** [docs/submission.md](docs/submission.md)

## How it works

1. A contributor creates an anonymous vault (no sign-up) and adds data. It is encrypted on the device; only a salted fingerprint goes on-chain.
2. An organization registers, is verified by an admin and stakes CONSO.
3. The organization posts a request with a purpose and a reward, and locks the payment in escrow.
4. Contributors approve or decline, and can revoke at any time.
5. Once a minimum group has approved, an approved calculation runs over the group and returns only the combined result.
6. The escrow contract pays each contributor, takes a 10% protocol fee and refunds unused funds. Each contributor sees the use in their log.

## Contracts (Fuji)

| Contract | Address | Role |
|---|---|---|
| ConsoToken | `0x3C6785f15871BDda114f3D404b47c253791E1b5c` | CONSO ERC-20 reward token with a demo faucet |
| OrgRegistry | `0x77b77B4f962dAD68683482934BaCf4eA2f4d0C36` | Organization registration, verification, staking, slashing |
| ConsentVault | `0xCE4f5927292A1Beb8bD602292576e67b0280DCCA` | Data fingerprints and per-request permissions |
| RequestEscrow | `0x4991698DE6d4785E99D7FBDB6D78e2D772543bDF` | Funded requests, minimum-group rule, payouts, usage log |

## Repository layout

| Path | Contents |
|---|---|
| `contracts-pkg/` | Solidity contracts, Hardhat tests, deploy and admin scripts, deployment record |
| `frontend/` | Next.js web app (phone-width), API routes and the compute node |
| `frontend/DESIGN.md` | The design system |
| `frontend/lib/conso/` | Contract addresses and ABIs, in-app wallet, encryption, client and server logic |
| `docs/` | Submission text, the frontend brief and logo files |

## Run it locally

Contracts:

```bash
cd contracts-pkg
npm install
npx hardhat test
```

Web app (uses the contracts already deployed on Fuji):

```bash
cd frontend
npm install
echo "RUNNER_PRIVATE_KEY=<a Fuji key holding test AVAX, set as the escrow runner>" > .env.local
npm run dev
```

Without a Vercel Blob store configured, encrypted records are kept in `frontend/.data/` during local development.

Contributors need no wallet. The organization and admin roles need the Core wallet in the browser: the Core extension on desktop, or the Browser tab inside the Core mobile app, with Testnet Mode on.

## What is simulated in this MVP

- The computation runs on a trusted server, not inside a secure enclave.
- Rewards are paid publicly on-chain; payout privacy is not built.
- Anonymity comes from a fresh in-app wallet, not zero-knowledge proofs.
- Organization documents are recorded and fingerprinted, not checked against real registries.
- Demo data is synthetic.

## Stack

Solidity 0.8.24, OpenZeppelin 5, Hardhat, ethers.js 6, Next.js 16, React 19, TypeScript, Tailwind CSS 4, Vercel and Vercel Blob.
