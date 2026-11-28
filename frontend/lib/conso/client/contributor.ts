import { ethers } from "ethers";
import { ADDR, CATEGORIES, CHAIN_ID, CategoryKey, EXPLORER_TX, RPC_URL, categoryLabel, contracts, readProvider, settled, EyeRecord } from "../shared";
import { encryptRecord } from "./crypto";
import { signedCall } from "./api";

const KEY = "conso.vault.key";
const SECRETS = "conso.vault.secrets"; // dataId -> { key, salt }; never leaves the device except on permission

type Secrets = Record<string, { key: string; salt: string }>;
const loadSecrets = (): Secrets => { try { return JSON.parse(localStorage.getItem(SECRETS) ?? "{}"); } catch { return {}; } };
const saveSecrets = (s: Secrets) => localStorage.setItem(SECRETS, JSON.stringify(s));

/**
 * Demo only: set this device's vault aside so another contributor can be created in the same browser.
 * The key is kept under "conso.vault.parked"; per-item secrets are keyed by data id and are unaffected.
 */
export function parkVault() {
  const pk = localStorage.getItem(KEY);
  if (!pk) return;
  let all: string[] = [];
  try { all = JSON.parse(localStorage.getItem("conso.vault.parked") ?? "[]"); } catch { /* start a fresh list */ }
  all.push(pk);
  localStorage.setItem("conso.vault.parked", JSON.stringify(all));
  localStorage.removeItem(KEY);
}

export function hasVault() { try { return !!localStorage.getItem(KEY); } catch { return false; } }

function wallet(): ethers.Wallet {
  const pk = localStorage.getItem(KEY);
  if (!pk) throw new Error("No vault on this device yet");
  return new ethers.Wallet(pk, readProvider());
}
export const vaultAddress = () => wallet().address;

async function ensureFunded(address: string) {
  const res = await fetch("/api/fund", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address }) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not prepare your vault");
}

/** Creates an anonymous in-app wallet. No name, email or sign-up. */
export async function createVault() {
  if (!hasVault()) localStorage.setItem(KEY, ethers.Wallet.createRandom().privateKey);
  const address = vaultAddress();
  await ensureFunded(address);
  return { address };
}

const tx = async (p: Promise<ethers.ContractTransactionResponse>) => settled((await (await p).wait())!);

/** An off-chain save that follows a mined transaction: retry dropped connections and server hiccups before giving up. */
async function upload(...args: Parameters<typeof signedCall>) {
  for (let i = 0; ; i++) {
    try { return await signedCall(...args); }
    catch (e) {
      const status = (e as { status?: number })?.status;
      if (i >= 2 || (status && status < 500)) throw e;
      await new Promise((res) => setTimeout(res, 2000));
    }
  }
}

export async function addData(category: CategoryKey, record: EyeRecord) {
  const w = wallet();
  await ensureFunded(w.address);
  const enc = await encryptRecord(record);
  const { vault } = contracts(w);
  const receipt = await tx(vault.addData(enc.commitment, CATEGORIES[category].id));
  const log = receipt.logs.map((l) => { try { return vault.interface.parseLog(l); } catch { return null; } }).find((l) => l?.name === "DataAdded");
  const dataId = log!.args.dataId.toString();
  const s = loadSecrets(); s[dataId] = { key: enc.key, salt: enc.salt }; saveSecrets(s);
  try {
    await upload(w, "POST", "/api/data", "data.put", dataId, { dataId, ciphertext: enc.ciphertext, iv: enc.iv });
  } catch (e) {
    // Not saved: forget this item's key so an approval never picks a record the compute node cannot read.
    const t = loadSecrets(); delete t[dataId]; saveSecrets(t);
    throw e;
  }
  return { dataId, txHash: receipt.hash };
}

export async function listData() {
  const { vault } = contracts(readProvider());
  const items = await vault.itemsOf(vaultAddress());
  return items.filter((i: any) => !i.deleted).map((i: any) => ({ id: i.id.toString(), category: categoryLabel(i.category), categoryId: i.category as string, addedAt: new Date(Number(i.addedAt) * 1000) }));
}

/** Marks the item deleted on-chain, removes the ciphertext and destroys the key. */
export async function deleteData(dataId: string) {
  const w = wallet();
  // A permission that still points at this item would block the organization's run for the whole group, so revoke it first.
  const read = contracts(readProvider());
  for (const k of await read.vault.consentsOf(w.address)) {
    if (Number(k.status) !== 1 || k.dataId.toString() !== dataId) continue;
    const stillCollecting = Number((await read.escrow.getRequest(k.requestId)).status) === 0; // finished requests keep their history
    if (stillCollecting) await revokePermission(k.requestId.toString());
  }
  const receipt = await tx(contracts(w).vault.deleteData(dataId));
  await signedCall(w, "DELETE", "/api/data", "data.delete", dataId, { dataId });
  const s = loadSecrets(); delete s[dataId]; saveSecrets(s);
  return { txHash: receipt.hash };
}

export type RequestView = {
  id: string; orgAddress: string; orgName: string; verified: boolean; purpose: string; category: string; categoryId: string;
  fieldsWanted: string[]; reward: string; minGroup: number; approvals: number; contributorsWanted: number; expiresAt: Date;
  status: "Collecting" | "Ready" | "Running" | "Completed" | "Cancelled" | "Expired"; result?: string; myPermission: "None" | "Active" | "Revoked";
};

export async function listRequests(forAddress?: string): Promise<RequestView[]> {
  const c = contracts(readProvider());
  const me = forAddress ?? (hasVault() ? vaultAddress() : undefined);
  const [reqs, orgs] = await Promise.all([c.escrow.getRequests(), c.registry.getOrgs()]);
  const orgBy = new Map<string, any>(orgs.map((o: any) => [o.account.toLowerCase(), o]));
  return Promise.all(reqs.map(async (r: any) => {
    const [count, consent] = await Promise.all([c.vault.consentCount(r.id), me ? c.vault.getConsent(r.id, me) : null]);
    const approvals = Number(r.status) === 1 ? Number(r.cohort) : Number(count);
    const org = orgBy.get(r.org.toLowerCase());
    const expired = Date.now() / 1000 > Number(r.expiresAt);
    const status = Number(r.status) === 1 ? "Completed" : Number(r.status) === 2 ? "Cancelled" : r.runRequested ? "Running" : expired ? "Expired" : approvals >= Number(r.minGroup) ? "Ready" : "Collecting";
    return {
      id: r.id.toString(), orgAddress: r.org, orgName: org?.name ?? "Unknown organization", verified: Number(org?.status) === 2,
      purpose: r.purpose, category: categoryLabel(r.category), categoryId: r.category, fieldsWanted: String(r.fieldsWanted).split(",").map((s) => s.trim()).filter(Boolean),
      reward: ethers.formatEther(r.rewardPerContributor), minGroup: Number(r.minGroup), approvals, contributorsWanted: Number(r.maxContributors),
      expiresAt: new Date(Number(r.expiresAt) * 1000), status, result: r.resultSummary || undefined,
      myPermission: consent ? (["None", "Active", "Revoked"] as const)[Number(consent.status)] : "None",
    } as RequestView;
  }));
}

/** Records permission on-chain, then releases this item's key to the compute node for this request only. */
export async function approveRequest(requestId: string) {
  const w = wallet();
  const c = contracts(w);
  const [req, mine] = await Promise.all([c.escrow.getRequest(requestId), c.vault.getConsent(requestId, w.address)]);
  const secrets = loadSecrets();
  let dataId: string;
  let txHash: string | undefined;
  if (Number(mine.status) === 1) {
    // Already recorded by an earlier attempt: only the key still needs to reach the compute node.
    dataId = mine.dataId.toString();
  } else {
    const items: { id: string; categoryId: string }[] = (await listData()).filter((d: { categoryId: string }) => d.categoryId === req.category);
    if (!items.length) throw new Error("Add data in this category first");
    const item = items.reverse().find((d) => secrets[d.id]); // newest item this device holds the key for
    if (!item) throw new Error("This data was added on another device");
    dataId = item.id;
    txHash = (await tx(c.vault.grantConsent(requestId, dataId))).hash;
  }
  const secret = secrets[dataId];
  if (!secret) throw new Error("This data was added on another device");
  await upload(w, "POST", "/api/key", "key.put", requestId, { requestId, dataId, key: secret.key, salt: secret.salt });
  return { txHash };
}

export async function revokePermission(requestId: string) {
  const w = wallet();
  const receipt = await tx(contracts(w).vault.revokeConsent(requestId));
  await upload(w, "DELETE", "/api/key", "key.delete", requestId, { requestId });
  return { txHash: receipt.hash };
}

export async function listPermissions() {
  const c = contracts(readProvider());
  const [consents, reqs] = await Promise.all([c.vault.consentsOf(vaultAddress()), listRequests()]);
  return consents.map((k: any) => {
    const r = reqs.find((x) => x.id === k.requestId.toString())!;
    const active = Number(k.status) === 1;
    return { requestId: r.id, orgName: r.orgName, purpose: r.purpose, grantedAt: new Date(Number(k.grantedAt) * 1000), expiresAt: r.expiresAt,
      status: !active ? "Revoked" : r.expiresAt.getTime() < Date.now() && r.status !== "Completed" ? "Expired" : "Active" };
  });
}

// Proof links found so far, and the uses already searched for, per vault. Keeps background refreshes light.
const proofFound = new Map<string, string>();
const proofSearched = new Set<string>();
const ESCROW_RECORD = `https://testnet.snowtrace.io/address/${ADDR.RequestEscrow}`;

export async function usageLog() {
  const c = contracts(readProvider());
  const me = vaultAddress();
  const [usage, orgs] = await Promise.all([c.escrow.usageOf(me), c.registry.getOrgs()]);
  const name = (a: string) => orgs.find((o: any) => o.account.toLowerCase() === a.toLowerCase())?.name ?? "Unknown organization";
  const keyOf = (u: any) => `${me}:${u.requestId.toString()}`;
  if (usage.some((u: any) => !proofSearched.has(keyOf(u)))) {
    // The public RPC accepts at most 100 blocks per log query (and per batch), so scan the last
    // 2,000 blocks (about an hour) in 100-block chunks on a provider that does not batch.
    const lp = new ethers.JsonRpcProvider(RPC_URL, CHAIN_ID, { staticNetwork: true, batchMaxCount: 1 });
    const esc = contracts(lp).escrow;
    const head = await lp.getBlockNumber().catch(() => 0);
    const chunks = head ? await Promise.all(Array.from({ length: 20 }, (_, i) =>
      esc.queryFilter(esc.filters.DataUsed(null, me), Math.max(0, head - 99 - i * 100), head - i * 100).catch(() => null))) : [null];
    for (const e of chunks.flat() as any[]) if (e) proofFound.set(`${me}:${e.args.requestId.toString()}`, EXPLORER_TX + e.transactionHash);
    // Only stop searching for these uses once the whole window was read; a dropped chunk is retried next time.
    if (chunks.every((x) => x)) for (const u of usage) proofSearched.add(keyOf(u));
  }
  // Older uses fall back to the contract's page on the public record, so every entry has a proof link.
  return usage.map((u: any) => ({ requestId: u.requestId.toString(), orgName: name(u.org), category: categoryLabel(u.category), purpose: u.purpose,
    reward: ethers.formatEther(u.reward), date: new Date(Number(u.usedAt) * 1000), proofUrl: proofFound.get(keyOf(u)) ?? ESCROW_RECORD })).reverse();
}

export async function summary() {
  const c = contracts(readProvider());
  const me = vaultAddress();
  const [bal, earned, perms] = await Promise.all([c.token.balanceOf(me), c.escrow.totalEarned(me), listPermissions()]);
  return { balance: ethers.formatEther(bal), totalEarned: ethers.formatEther(earned), activePermissions: perms.filter((p: { status: string }) => p.status === "Active").length };
}
