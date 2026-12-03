# Consentry — Locked Scope & Frontend Brief (hackathon MVP)

## What Consentry is
A digital data bank. People add sensitive health data to an anonymous vault. Verified organizations ask permission to use it for a stated purpose. When a person approves and their data is used, they receive CSTY tokens as a reward, and they can always see who used what, and why.

## Locked decisions
- Web app laid out for mobile (phone-width first). English only.
- Chain: Avalanche Fuji testnet. Reward token: CSTY (our own test token).
- **Contributors:** in-app wallet, created silently on "Create anonymous vault". No wallet popup, no sign-up, no name, no email. Transactions happen in the background with a progress state.
- **Organizations and Admin:** connect with **Core** wallet.
- Buyer market: UK. Launch vertical: eye health / glaucoma (synthetic data).
- Minimum group size: 3 in the demo (10 in production). The UI must show the number from data, not hard-code it.
- Three roles: Contributor, Organization, Admin. A role chooser on the welcome screen.

## Tone and wording
- Calm and trustworthy: closer to a bank or health app than a crypto app.
- Say "vault", "permission", "reward", "earnings".
- Never say "sell your data" or "payment for data". The reward is for a specific approved use.
- No wallet jargon for contributors (no "sign", "gas", "address").

## Contributor screens
1. **Welcome** — one-line promise, "Create anonymous vault" button, small links: "I'm an organization", "Admin".
2. **Home** — CSTY balance, total earned, number of active permissions, recent activity.
3. **Add data** — choose a category, fill a short form, then confirmation: "Encrypted on your device".
   - Demo form (Eye health / glaucoma): eye pressure (mmHg), age range, years since diagnosis.
   - Other categories shown as "coming soon": Wearables, General health survey.
4. **My data** — items in the vault, each with a prominent **Delete** button.
5. **Requests** — list of cards. Each card shows: organization name with "Verified" badge, purpose, data wanted, duration, reward per contributor, "Your data is only used in groups of N or more", progress (e.g. 2 of 3 approved), Approve / Decline.
6. **Request detail** — plain-language permission text, exact fields used, what the organization receives (aggregate results only, never raw data), expiry date, Approve.
7. **My permissions** — active, revoked and expired. Each active one has a prominent **Revoke** button.
8. **Usage log** — timeline: "Organization X used your Y data for Z — you earned N CSTY", with a "View proof" link (opens the transaction).
9. **Wallet** — balance and reward history.

## Organization screens (Core wallet)
1. **Connect** — "Connect Core wallet".
2. **Register** — form fields:
   - Organization name
   - Companies House number
   - ICO registration number
   - Data protection contact (name, email)
   - Research ethics approval reference (optional)
   - Checkbox: accept data-use agreement
3. **Verification status** — Pending / Verified / Revoked, plus "Stake CSTY" (amount, button) and a demo-only "Get test CSTY" button.
4. **Create request** — category, purpose, data fields wanted, reward per contributor, number of contributors wanted (minimum shown), duration, total cost summary, "Fund request".
5. **My requests** — list with status: Collecting / Ready / Completed.
6. **Request status** — approvals collected (e.g. 2 of 3), "Run computation" (disabled until the minimum is reached), result view with aggregate numbers only, "View proof" link.

## Admin screens (Core wallet)
1. **Organizations** — list of registrations with submitted details, **Verify** and **Revoke** buttons, status badges.

## States to design for every action
Empty, loading, transaction pending ("Securing your permission…"), success, failure with retry, permission revoked, wrong network (Core not on Fuji).

## Demo flow (must work end to end)
1. Organization connects Core, registers, gets test CSTY.
2. Admin verifies the organization; organization stakes.
3. Organization creates and funds a request.
4. Three contributors each create a vault, add glaucoma data and approve the request.
5. Organization runs the computation and sees the aggregate result.
6. Each contributor's balance goes up and the usage log shows the entry.
7. A contributor revokes a permission.

## Placeholder data
- Organization: "Meridian Eye Research" (verified), Companies House 01234567, ICO ZA000000
- Purpose: "Study of eye-pressure trends in glaucoma patients aged 40–70"
- Data wanted: eye pressure readings, age range, years since diagnosis
- Reward: 25 CSTY per contributor. Duration: 30 days. Stake: 1,000 CSTY.
- Result: "Average eye pressure: 21.4 mmHg across 3 contributors"

---

# What to deliver (so the frontend can be merged with the contracts)

**Where:** the private GitHub repo `consentry`, in a top-level folder named `frontend/`. Push early and often; a first push with just Welcome and Home is useful.

**Preferred format:** a Next.js (App Router) + TypeScript + Tailwind project that runs with `npm install` and `npm run dev`. If Claude Design only exports plain HTML/CSS or standalone React components, push those as they are and I will convert them.

**Structure**
- One route per screen, named as above (e.g. `/contributor/home`, `/contributor/requests`, `/org/register`, `/org/requests/[id]`, `/admin`).
- One reusable component per repeated element: request card, permission row, usage-log entry, balance tile, status badge, transaction-state banner.
- **All placeholder data in one file:** `frontend/lib/mock.ts`. Screens read from it and nowhere else. I replace this one file with live chain data.
- **All actions as empty functions in one file:** `frontend/lib/actions.ts`, e.g. `createVault()`, `addData(form)`, `approveRequest(id)`, `revokePermission(id)`, `deleteData(id)`, `connectCore()`, `registerOrg(form)`, `stake(amount)`, `getTestTokens()`, `createRequest(form)`, `runComputation(id)`, `verifyOrg(address)`, `revokeOrg(address)`. Buttons call these; each returns a promise so loading and success states work.
- **No blockchain or wallet code.** No ethers, viem, wagmi or wallet libraries. I add those.
- Design tokens (colors, fonts, spacing) in the Tailwind config or one CSS file, not scattered inline.
- Logo and icons in `frontend/public/`.

**Data shapes to design against**
- Request: id, organization name, verified flag, purpose, fields wanted, reward per contributor, minimum group size, approvals so far, contributors wanted, expiry date, status (Collecting / Ready / Completed), result (text, optional).
- Permission: request id, organization name, purpose, granted date, expiry date, status (Active / Revoked / Expired).
- Usage entry: organization name, data category, purpose, reward amount, date, proof link.
- Data item: id, category, date added.
- Organization: name, Companies House number, ICO number, contact, status (Pending / Verified / Revoked), stake amount.
