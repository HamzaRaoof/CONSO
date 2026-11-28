import { ethers } from "ethers";
import { CATEGORIES, CategoryKey, EXPLORER_TX, categoryLabel, contracts, readProvider, EyeRecord } from "../shared";
import { encryptRecord } from "./crypto";
import { signedCall } from "./api";

const KEY = "conso.vault.key";
const SECRETS = "conso.vault.secrets"; // dataId -> { key, salt }; never leaves the device except on permission

type Secrets = Record<string, { key: string; salt: string }>;
const loadSecrets = (): Secrets => { try { return JSON.parse(localStorage.getItem(SECRETS) ?? "{}"); } catch { return {}; } };
const saveSecrets = (s: Secrets) => localStorage.setItem(SECRETS, JSON.stringify(s));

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

const tx = async (p: Promise<ethers.ContractTransactionResponse>) => { const r = await (await p).wait(); return r!; };

export async function addData(category: CategoryKey, record: EyeRecord) {
  const w = wallet();
  await ensureFunded(w.address);
  const enc = await encryptRecord(record);
  const { vault } = contracts(w);
  const receipt = await tx(vault.addData(enc.commitment, CATEGORIES[category].id));
  const log = receipt.logs.map((l) => { try { return vault.interface.parseLog(l); } catch { return null; } }).find((l) => l?.name === "DataAdded");
  const dataId = log!.args.dataId.toString();
  const s = loadSecrets(); s[dataId] = { key: enc.key, salt: enc.salt }; saveSecrets(s);
  await signedCall(w, "POST", "/api/data", "data.put", dataId, { dataId, ciphertext: enc.ciphertext, iv: enc.iv });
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
  const req = await c.escrow.getRequest(requestId);
  const item = (await listData()).find((d: { categoryId: string }) => d.categoryId === req.category);
  if (!item) throw new Error("Add data in this category first");
  const secret = loadSecrets()[item.id];
  if (!secret) throw new Error("This data was added on another device");
  const receipt = await tx(c.vault.grantConsent(requestId, item.id));
  await signedCall(w, "POST", "/api/key", "key.put", requestId, { requestId, dataId: item.id, key: secret.key, salt: secret.salt });
  return { txHash: receipt.hash };
}

export async function revokePermission(requestId: string) {
  const w = wallet();
  const receipt = await tx(contracts(w).vault.revokeConsent(requestId));
  await signedCall(w, "DELETE", "/api/key", "key.delete", requestId, { requestId });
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

export async function usageLog() {
  const c = contracts(readProvider());
  const me = vaultAddress();
  const [usage, orgs] = await Promise.all([c.escrow.usageOf(me), c.registry.getOrgs()]);
  const name = (a: string) => orgs.find((o: any) => o.account.toLowerCase() === a.toLowerCase())?.name ?? "Unknown organization";
  const proofs = await c.escrow.queryFilter(c.escrow.filters.DataUsed(null, me), -2000).catch(() => []);
  const proofOf = new Map(proofs.map((e: any) => [e.args.requestId.toString(), EXPLORER_TX + e.transactionHash]));
  return usage.map((u: any) => ({ requestId: u.requestId.toString(), orgName: name(u.org), category: categoryLabel(u.category), purpose: u.purpose,
    reward: ethers.formatEther(u.reward), date: new Date(Number(u.usedAt) * 1000), proofUrl: proofOf.get(u.requestId.toString()) })).reverse();
}

export async function summary() {
  const c = contracts(readProvider());
  const me = vaultAddress();
  const [bal, earned, perms] = await Promise.all([c.token.balanceOf(me), c.escrow.totalEarned(me), listPermissions()]);
  return { balance: ethers.formatEther(bal), totalEarned: ethers.formatEther(earned), activePermissions: perms.filter((p: { status: string }) => p.status === "Active").length };
}
