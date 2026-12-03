# Consentry — hackathon submission text

Live app: https://consentry-app.vercel.app
Repository: https://github.com/HamzaRaoof/conso
Network: Avalanche Fuji testnet (C-Chain, chain ID 43113)

## Full description

Consentry is a digital data bank. People deposit sensitive personal data, starting with health data, into an anonymous vault and earn tokens each time a verified organization uses it with their permission. Every use is recorded on-chain, so a contributor always knows who used their data, for what purpose, and what they were paid.

**The problem.** Research and medical-AI organizations need real-world patient data, and patients are the source of it, yet patients rarely control where it goes or share in its value. The most useful data is also the most sensitive. A glaucoma patient's eye readings, for example, are tied to their identity, so sharing them today means trusting an intermediary with both the data and the name behind it.

**How Consentry works.**

- **Anonymous vault.** A contributor taps one button and gets a vault. There is no sign-up, name or email. The app creates a wallet silently on the device, so the contributor never handles keys or pays network fees.
- **Encrypted on the device.** Data is encrypted in the browser before it leaves the phone. Only a salted fingerprint of it goes on-chain, which proves the record exists and has not been altered without revealing anything about it.
- **Verified organizations.** An organization registers with its company details (for the UK launch market: Companies House number, ICO registration and a data-protection contact). An admin reviews them and attests on-chain. The organization must also stake CSTY tokens, which are forfeited if it is revoked for misuse.
- **Permission per request.** A verified organization posts a request stating the data it wants, the purpose, the reward and the duration, and locks the full payment in escrow. Each contributor sees exactly who is asking and why, and approves or declines. Permission can be revoked at any time.
- **Computation, not copies.** The organization never receives individual records. An approved calculation runs over the group of consenting contributors and returns only the combined result, and only when the group reaches a minimum size, so no single person's data can be singled out.
- **Automatic reward.** When the result is posted, the escrow contract pays every contributor whose data was included, takes a 10% protocol fee and refunds any unused funds to the organization.
- **Audit trail.** Each contributor has a usage log showing which organization used which data, for what purpose and for what reward, with a link to the transaction.

**Who it is for.** Contributors are everyday people, first in markets where crypto adoption is high and small earnings are meaningful (our research points to Nigeria, India and the Philippines). Buyers are research and medical-AI organizations, starting in the UK. The first vertical is patient-reported health data, with glaucoma as the demo case, but the same model fits any industry that needs sensitive personal data with consent.

**What the demo shows.** The full flow runs live on Fuji: an organization registers, is verified and stakes; it funds a request for a glaucoma eye-pressure study; three anonymous contributors add data and approve; the computation returns the group average; each contributor is paid 25 CSTY and sees the use in their log; a contributor revokes permission.

**What is simulated in this MVP.** The computation runs on a trusted server rather than inside a secure enclave. Rewards are paid publicly on-chain, so payout privacy is not yet built. Anonymity comes from a fresh in-app wallet rather than zero-knowledge proofs. Organization documents are recorded and fingerprinted but not checked against real registries. The data in the demo is synthetic.

**Where it goes next.** Secure-enclave computation with on-chain attestation, private reward claims, zero-knowledge proof of a diagnosis from a clinic, and a dedicated Avalanche L1 where only verified organizations can transact, using Avalanche's built-in transaction allowlist.

## How it's made

**Smart contracts (Solidity 0.8.24, OpenZeppelin 5, deployed on Avalanche Fuji).** Four contracts carry all of the trust logic:

- `ConsentryToken` — the CSTY ERC-20 reward token, with a demo faucet.
  `0x399267b917EeAD2Cb88c603A38dFe360589E0196`
- `OrgRegistry` — organization registration, admin verification, staking and slashing. Other contracts ask it whether an organization is verified and staked.
  `0x1433845842883f835e2472c462156CAFBe91eA30`
- `ConsentVault` — data fingerprints (salted hashes) and per-request permissions, with grant, revoke and delete.
  `0x27ce4A5a49Cf367439bc7532c0B39C4dbE483Bf1`
- `RequestEscrow` — funded requests, the minimum-group rule, reward payout, the protocol fee, refunds and each contributor's usage log.
  `0x7B91E3FEb2049648dD2D65ce1fBE5a74c75C8214`

They were developed and tested with Hardhat (nine tests covering the full flow, the minimum-group lock, revocation before and after a run, cancellation, expiry and slashing) and deployed with a plain ethers.js script. No personal data is stored on-chain.

**Frontend (Next.js 16, React 19, TypeScript, Tailwind CSS 4).** A phone-width web app with three roles. Contributors use an in-app wallet: an ethers.js key generated in the browser, with a server route that sends each new vault a small amount of test AVAX so contributors never see network fees. Organizations and the admin connect the Core wallet, found through EIP-6963 wallet discovery, and are switched to Fuji automatically. The visual design system (dark canvas, hairline cards, pill buttons, one coral accent, Inter Tight) is documented in the repository.

**Privacy layer.** Records are encrypted in the browser with AES-256-GCM using the Web Crypto API. The on-chain commitment is a keccak-256 hash of a random salt and the ciphertext hash. The ciphertext is stored in private Vercel Blob storage. When a contributor approves a request, the app releases that record's key for that request only; revoking removes it, and deleting data destroys both the ciphertext and the key.

**Compute node.** A server route acts as the compute operator. It reads the list of consenting contributors from the chain, checks each ciphertext against its on-chain commitment, decrypts, runs the one approved aggregate query, and posts only the result and its hash to `RequestEscrow`, which then pays contributors. The contract refuses to complete a request below the minimum group size. In production this operator is replaced by a secure enclave.

**Infrastructure.** Hosted on Vercel, deployed from GitHub on every push. API calls from wallets are authorised with signed messages rather than accounts or passwords.

**Notable details.**

- The public Fuji endpoint can answer from a node that is a block behind and rate-limits bursts of requests. The app waits for the node to catch up after each transaction, retries quietly, and serves proof links from its own record instead of scanning chain logs.
- The whole seven-step demo flow was verified end to end on the live deployment with an automated browser sending real Fuji transactions.
- The project was planned and built during the hackathon with Claude Code as the AI coding assistant.
