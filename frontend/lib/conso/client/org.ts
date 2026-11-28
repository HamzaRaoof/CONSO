import { ethers } from "ethers";
import { ADDR, CATEGORIES, CHAIN_ID_HEX, CategoryKey, RPC_URL, contracts, readProvider, settled } from "../shared";
import { signedCall } from "./api";
import { listRequests } from "./contributor";

declare global { interface Window { avalanche?: ethers.Eip1193Provider; core?: ethers.Eip1193Provider; ethereum?: ethers.Eip1193Provider } }

type Announced = { info?: { name?: string; rdns?: string }; provider: ethers.Eip1193Provider };
let found: ethers.Eip1193Provider | undefined;

/**
 * Find the browser wallet. Wallets announce themselves in different ways and some only after
 * the page has loaded, so listen for announcements (EIP-6963), check the known globals, and
 * give a late wallet up to two seconds. Core is preferred when several wallets are installed.
 */
export async function findWallet(): Promise<ethers.Eip1193Provider | undefined> {
  if (typeof window === "undefined") return undefined;
  if (found) return found;
  const announced: Announced[] = [];
  const onAnnounce = (e: Event) => { const d = (e as CustomEvent<Announced>).detail; if (d?.provider) announced.push(d); };
  window.addEventListener("eip6963:announceProvider", onAnnounce);
  const isCore = (a: Announced) => /core|avalanche|avax/i.test(`${a.info?.name ?? ""} ${a.info?.rdns ?? ""}`);
  const pick = () => announced.find(isCore)?.provider ?? window.avalanche ?? window.core ?? announced[0]?.provider ?? window.ethereum;
  try {
    for (let i = 0; i < 8; i++) {
      window.dispatchEvent(new Event("eip6963:requestProvider"));
      const p = pick();
      // Prefer Core, but take any wallet once it is clear Core is not going to appear.
      if (p && (i >= 2 || p === window.avalanche || p === window.core || announced.some((a) => isCore(a) && a.provider === p))) { found = p; return p; }
      await new Promise((r) => setTimeout(r, 250));
    }
    found = pick();
    return found;
  } finally { window.removeEventListener("eip6963:announceProvider", onAnnounce); }
}

let signer: ethers.Signer | null = null;

/** Connect the Core wallet (falls back to any injected wallet) and switch it to Fuji. */
export async function connectCore() {
  const injected = await findWallet();
  if (!injected) throw new Error("No wallet found here. Use Chrome with the Core extension, or the Browser tab inside the Core mobile app.");
  await injected.request({ method: "eth_requestAccounts" });
  // Declining the switch leaves Core on another network: say so, and do not open a second prompt.
  const declined = (e: any) => {
    if (e?.code === 4001 || e?.code === "ACTION_REJECTED") throw new Error("Core is on a different network. Switch to Avalanche Fuji to continue.");
  };
  try {
    await injected.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_ID_HEX }] });
  } catch (e) {
    declined(e);
    try {
      await injected.request({ method: "wallet_addEthereumChain", params: [{ chainId: CHAIN_ID_HEX, chainName: "Avalanche Fuji C-Chain", rpcUrls: [RPC_URL],
        nativeCurrency: { name: "AVAX", symbol: "AVAX", decimals: 18 }, blockExplorerUrls: ["https://testnet.snowtrace.io"] }] });
    } catch (e2) { declined(e2); throw e2; }
  }
  signer = await new ethers.BrowserProvider(injected).getSigner();
  return { address: await signer.getAddress() };
}

const need = () => { if (!signer) throw new Error("Connect your Core wallet first"); return signer; };
const tx = async (p: Promise<ethers.ContractTransactionResponse>) => settled((await (await p).wait())!);
export const connectedAddress = async () => (signer ? signer.getAddress() : null);
/** The admin is whoever owns the registry on-chain, so it can be handed to another wallet. */
export const isAdmin = async () => { const a = await connectedAddress(); return !!a && a.toLowerCase() === String(await contracts(readProvider()).registry.owner()).toLowerCase(); };

export type OrgForm = { name: string; companiesHouse: string; ico: string; contactName: string; contactEmail: string; ethicsRef?: string; acceptedAgreement: boolean };

/** Details are stored off-chain; only their hash and the name go on-chain. */
export async function registerOrg(form: OrgForm) {
  const s = need();
  if (!form.acceptedAgreement) throw new Error("Accept the data-use agreement to continue");
  const details = JSON.stringify(form);
  const address = await s.getAddress();
  // If an earlier attempt already registered on-chain, only the details still need saving.
  const existing = await contracts(readProvider()).registry.getOrg(address);
  const receipt = Number(existing.status) === 0 ? await tx(contracts(s).registry.register(form.name, ethers.id(details))) : undefined;
  await signedCall(s, "POST", "/api/org", "org.put", address, { details });
  return { txHash: receipt?.hash };
}

export async function orgStatus(address?: string) {
  const a = address ?? (await need().getAddress());
  const c = contracts(readProvider());
  const [o, min, bal, active] = await Promise.all([c.registry.getOrg(a), c.registry.minStake(), c.token.balanceOf(a), c.registry.isActive(a)]);
  return { address: a, name: o.name as string, status: (["None", "Pending", "Verified", "Revoked"] as const)[Number(o.status)],
    stake: ethers.formatEther(o.stake), minStake: ethers.formatEther(min), balance: ethers.formatEther(bal), active: active as boolean };
}

/** The smallest group the protocol accepts for a request (3 on the test network). */
export const groupFloor = async () => Number(await contracts(readProvider()).escrow.MIN_GROUP_FLOOR());

/** Demo only: 5,000 test CONSO, once per hour. */
export async function getTestTokens() { return { txHash: (await tx(contracts(need()).token.faucet())).hash }; }

async function approveIfNeeded(spender: string, amount: bigint) {
  const s = need(); const { token } = contracts(s);
  if ((await token.allowance(await s.getAddress(), spender)) < amount) await tx(token.approve(spender, amount));
}

export async function stake(amount: string) {
  const v = ethers.parseEther(amount);
  await approveIfNeeded(ADDR.OrgRegistry, v);
  return { txHash: (await tx(contracts(need()).registry.stake(v))).hash };
}

export type RequestForm = { category: CategoryKey; purpose: string; fieldsWanted: string[]; reward: string; minGroup: number; contributorsWanted: number; durationDays: number };

/** Total locked up front: reward x contributors, plus the 10% protocol fee. */
export const requestCost = (f: Pick<RequestForm, "reward" | "contributorsWanted">) => {
  const rewards = ethers.parseEther(f.reward || "0") * BigInt(f.contributorsWanted || 0);
  return { rewards: ethers.formatEther(rewards), fee: ethers.formatEther(rewards / 10n), total: ethers.formatEther(rewards + rewards / 10n) };
};

export async function createRequest(f: RequestForm) {
  const s = need();
  await approveIfNeeded(ADDR.RequestEscrow, ethers.parseEther(requestCost(f).total));
  const receipt = await tx(contracts(s).escrow.createRequest(f.purpose, CATEGORIES[f.category].id, f.fieldsWanted.join(", "), ethers.id("avg-eye-pressure-v1"),
    ethers.parseEther(f.reward), f.minGroup, f.contributorsWanted, f.durationDays * 86400));
  return { txHash: receipt.hash };
}

export async function myRequests() {
  const me = (await need().getAddress()).toLowerCase();
  return (await listRequests(me)).filter((r) => r.orgAddress.toLowerCase() === me);
}

/** Asks for the computation on-chain, then has the compute node run it and post the result. */
export async function runComputation(requestId: string) {
  const s = need();
  const req = await contracts(readProvider()).escrow.getRequest(requestId);
  if (!req.runRequested) await tx(contracts(s).escrow.requestRun(requestId));
  const res = await fetch("/api/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestId }) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "The computation failed");
  return json as { result: string; cohort: number; txHash: string };
}

export async function cancelRequest(requestId: string) { return { txHash: (await tx(contracts(need()).escrow.cancel(requestId))).hash }; }

// ---------- admin ----------

export async function listOrgs() {
  const c = contracts(readProvider());
  const orgs = await c.registry.getOrgs();
  return orgs.map((o: any) => ({ address: o.account as string, name: o.name as string, status: (["None", "Pending", "Verified", "Revoked"] as const)[Number(o.status)],
    stake: ethers.formatEther(o.stake), registeredAt: new Date(Number(o.registeredAt) * 1000), detailsHash: o.detailsHash as string }));
}

/** Admin only: fetch the off-chain registration details and check them against the on-chain hash. */
export async function orgDetails(orgAddress: string) {
  const json = await signedCall(need(), "POST", "/api/org/details", "org.get", orgAddress, { org: orgAddress });
  const onChain = (await contracts(readProvider()).registry.getOrg(orgAddress)).detailsHash;
  return { details: JSON.parse(json.details) as OrgForm, matchesChain: ethers.id(json.details) === onChain };
}

export async function verifyOrg(orgAddress: string) { return { txHash: (await tx(contracts(need()).registry.verify(orgAddress))).hash }; }
export async function revokeOrg(orgAddress: string) { return { txHash: (await tx(contracts(need()).registry.revoke(orgAddress))).hash }; }
