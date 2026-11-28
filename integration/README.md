# Conso integration layer

Framework-agnostic TypeScript that connects the UI to the Fuji contracts. It moves into `frontend/` once the screens land.

- `shared.ts` — contract addresses, ABIs, categories, chain settings.
- `client/contributor.ts` — in-app wallet and contributor actions (`createVault`, `addData`, `listRequests`, `approveRequest`, `revokePermission`, `deleteData`, `usageLog`, `summary`).
- `client/org.ts` — Core wallet connection, organization actions and admin actions.
- `client/crypto.ts` — on-device encryption and the on-chain commitment.
- `server/handlers.ts` — API route handlers: `fund`, `dataPut`/`dataDelete`, `keyPut`/`keyDelete`, `orgPut`/`orgGet`, `run` (the compute node).
- `server/store.ts` — private Vercel Blob storage.

Server environment: `RUNNER_PRIVATE_KEY` and a connected private Vercel Blob store.
