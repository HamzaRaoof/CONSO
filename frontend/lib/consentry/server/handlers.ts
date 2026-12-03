import { ethers } from "ethers";
import { ADDR, CHAIN_ID, RPC_URL, authMessage, contracts, EyeRecord } from "../shared";
import { delJson, getJson, putJson } from "./store";

const json = (body: unknown, status = 200) => Response.json(body, { status });
const provider = () => new ethers.JsonRpcProvider(RPC_URL, CHAIN_ID, { staticNetwork: true });
const runner = () => {
  const pk = process.env.RUNNER_PRIVATE_KEY;
  if (!pk) throw new Error("RUNNER_PRIVATE_KEY is not set");
  return new ethers.Wallet(pk, provider());
};
const lc = (a: string) => a.toLowerCase();

/** Checks the wallet signature on an API call. Returns the signer's address. */
function auth(body: any, action: string, subject: string): string {
  const { address, ts, sig } = body ?? {};
  if (!ethers.isAddress(address) || typeof ts !== "number" || typeof sig !== "string") throw new HttpError(400, "Missing signature");
  if (Math.abs(Date.now() - ts) > 5 * 60_000) throw new HttpError(401, "Signature expired");
  if (lc(ethers.verifyMessage(authMessage(action, subject, ts), sig)) !== lc(address)) throw new HttpError(401, "Bad signature");
  return lc(address);
}
class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
const wrap = (fn: (req: Request) => Promise<Response>) => async (req: Request) => {
  try { return await fn(req); } catch (e: any) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: e?.shortMessage ?? e?.reason ?? e?.message ?? "Server error" }, 500);
  }
};
/**
 * The public RPC can answer from a node a block or two behind the client's transaction.
 * Re-read for a few seconds until the expected state shows up; returns the last value read.
 */
async function eventually<T>(read: () => Promise<T>, ok: (v: T) => boolean): Promise<T | undefined> {
  let v: T | undefined;
  for (let i = 0; i < 6; i++) {
    try { v = await read(); if (ok(v)) return v; } catch { /* not visible on this node yet */ }
    if (i < 5) await new Promise((r) => setTimeout(r, 1000));
  }
  return v;
}
const idOf = (v: unknown) => { if (!/^\d+$/.test(String(v))) throw new HttpError(400, "Bad id"); return String(v); };

/** POST /api/fund — gives a new vault a little test AVAX so it can transact. */
export const fund = wrap(async (req) => {
  const { address } = await req.json();
  if (!ethers.isAddress(address)) throw new HttpError(400, "Bad address");
  const r = runner();
  const min = ethers.parseEther("0.0003");
  if ((await r.provider!.getBalance(address)) >= min) return json({ funded: false });
  // Vaults created seconds apart can be handed the same nonce; a short retry sorts that out.
  for (let i = 0; ; i++) {
    try {
      const t = await r.sendTransaction({ to: address, value: ethers.parseEther("0.001") });
      await t.wait();
      return json({ funded: true, txHash: t.hash });
    } catch (e) {
      if (i >= 3) throw e;
      await new Promise((res) => setTimeout(res, 1500));
    }
  }
});

/** POST/DELETE /api/data — ciphertext only; the server never sees the key here. */
export const dataPut = wrap(async (req) => {
  const b = await req.json(); const dataId = idOf(b.dataId); const a = auth(b, "data.put", dataId);
  const vault = contracts(provider()).vault;
  const item = await eventually(() => vault.getItem(dataId), (i) => lc(i.owner) === a);
  if (!item || lc(item.owner) !== a) throw new HttpError(403, "Not your data");
  if (typeof b.ciphertext !== "string" || b.ciphertext.length > 20_000) throw new HttpError(400, "Bad payload");
  await putJson(`data/${dataId}.json`, { owner: a, ciphertext: b.ciphertext, iv: b.iv });
  return json({ ok: true });
});
export const dataDelete = wrap(async (req) => {
  const b = await req.json(); const dataId = idOf(b.dataId); const a = auth(b, "data.delete", dataId);
  const item = await contracts(provider()).vault.getItem(dataId);
  if (lc(item.owner) !== a) throw new HttpError(403, "Not your data");
  await delJson(`data/${dataId}.json`);
  return json({ ok: true });
});

/** POST/DELETE /api/key — key released to the compute node for one request; removed on revoke. */
export const keyPut = wrap(async (req) => {
  const b = await req.json(); const requestId = idOf(b.requestId); const a = auth(b, "key.put", requestId);
  const dataId = idOf(b.dataId);
  const vault = contracts(provider()).vault;
  const granted = (c: any) => Number(c.status) === 1 && c.dataId.toString() === dataId;
  const consent = await eventually(() => vault.getConsent(requestId, a), granted);
  if (!consent || !granted(consent)) throw new HttpError(403, "No active permission");
  // Catch a missing record now, at approval time, not later when the whole group's run would fail.
  if (!(await getJson(`data/${dataId}.json`))) throw new HttpError(409, "Your data was not saved. Add it again.");
  await putJson(`keys/${requestId}/${a}.json`, { dataId, key: b.key, salt: b.salt });
  return json({ ok: true });
});
export const keyDelete = wrap(async (req) => {
  const b = await req.json(); const requestId = idOf(b.requestId); const a = auth(b, "key.delete", requestId);
  await delJson(`keys/${requestId}/${a}.json`);
  return json({ ok: true });
});

/** POST /api/org — registration details; POST /api/org/details — admin or the organization reads them back. */
export const orgPut = wrap(async (req) => {
  const b = await req.json(); const a = auth(b, "org.put", b.address);
  if (typeof b.details !== "string" || b.details.length > 5_000) throw new HttpError(400, "Bad payload");
  await putJson(`orgs/${a}.json`, { details: b.details });
  return json({ ok: true });
});
export const orgGet = wrap(async (req) => {
  const b = await req.json();
  if (!ethers.isAddress(b.org)) throw new HttpError(400, "Bad address");
  const a = auth(b, "org.get", b.org);
  const owner = lc(String(await contracts(provider()).registry.owner()));
  if (a !== owner && a !== lc(b.org)) throw new HttpError(403, "Admin only");
  const rec = await getJson<{ details: string }>(`orgs/${lc(b.org)}.json`);
  if (!rec) throw new HttpError(404, "No details on file");
  return json(rec);
});

const unb64 = (s: string) => Uint8Array.from(Buffer.from(s, "base64"));

/**
 * POST /api/run — the compute node. Runs the one approved query (averages) over the
 * records of contributors with an active on-chain permission, and posts only the
 * aggregate. Trusted operator in this demo; a secure enclave replaces it in production.
 */
export const run = wrap(async (req) => {
  const requestId = idOf((await req.json()).requestId);
  const r = runner();
  const c = contracts(r);
  const request = await eventually(() => c.escrow.getRequest(requestId), (q) => q.runRequested || Number(q.status) !== 0);
  if (!request) throw new HttpError(409, "Request not found");
  if (Number(request.status) !== 0) throw new HttpError(409, "Request is not open");
  if (!request.runRequested) throw new HttpError(409, "The organization has not requested the run");
  const contributors: string[] = await c.vault.getConsenters(requestId);
  if (contributors.length < Number(request.minGroup)) throw new HttpError(409, "Group is below the minimum size");

  const records: EyeRecord[] = [];
  for (const addr of contributors) {
    const k = await getJson<{ dataId: string; key: string; salt: string }>(`keys/${requestId}/${lc(addr)}.json`);
    const d = k && (await getJson<{ ciphertext: string; iv: string }>(`data/${k.dataId}.json`));
    if (!k || !d) throw new HttpError(409, "A contributor's data is unavailable; ask them to approve again");
    const item = await c.vault.getItem(k.dataId);
    const commitment = ethers.solidityPackedKeccak256(["bytes32", "bytes32"], [k.salt, ethers.id(d.ciphertext)]);
    if (commitment !== item.commitment || item.deleted) throw new HttpError(409, "A record does not match its on-chain commitment");
    const key = await crypto.subtle.importKey("raw", unb64(k.key), "AES-GCM", false, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(d.iv) }, key, unb64(d.ciphertext));
    records.push(JSON.parse(new TextDecoder().decode(plain)));
  }

  const n = records.length;
  const avg = (f: (r: EyeRecord) => number) => (records.reduce((s, x) => s + Number(f(x)), 0) / n).toFixed(1);
  // Report only what the organization asked for (and contributors were shown under "Data used").
  const parts = [`Average eye pressure: ${avg((x) => x.eyePressure)} mmHg`];
  if (String(request.fieldsWanted).includes("years since diagnosis")) parts.push(`average years since diagnosis: ${avg((x) => x.yearsSinceDiagnosis)}`);
  const result = `${parts.join("; ")} across ${n} contributor${n === 1 ? "" : "s"}`;
  const resultHash = ethers.solidityPackedKeccak256(["bytes32", "string"], [request.queryHash, result]);
  const receipt = await (await c.escrow.complete(requestId, resultHash, result)).wait();
  await putJson(`proofs/${requestId}.json`, { txHash: receipt!.hash }).catch(() => {});
  return json({ result, cohort: n, txHash: receipt!.hash });
});

/** GET /api/proof?ids=1,2 — transaction hash of each completed computation (public information). */
export const proofGet = wrap(async (req) => {
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter((x) => /^\d+$/.test(x)).slice(0, 25);
  const out: Record<string, string> = {};
  await Promise.all(ids.map(async (id) => { const r = await getJson<{ txHash: string }>(`proofs/${id}.json`); if (r?.txHash) out[id] = r.txHash; }));
  return json(out);
});
