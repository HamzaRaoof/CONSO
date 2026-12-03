import { put, get, del } from "@vercel/blob";
import { promises as fs } from "fs";
import path from "path";
import { ADDR } from "../shared";

// On Vercel (or whenever a Blob store is configured) records live in private Vercel Blob.
// In local development they fall back to files under .data/.
const useBlob = !!(process.env.VERCEL || process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
// Records are kept per deployment of the contracts, so ids from an earlier deployment never collide.
const NS = ADDR.RequestEscrow.slice(2, 10).toLowerCase();
const local = (p: string) => path.join(process.cwd(), ".data", p);

export async function putJson(p: string, value: unknown) {
  p = `${NS}/${p}`;
  if (!useBlob) { await fs.mkdir(path.dirname(local(p)), { recursive: true }); await fs.writeFile(local(p), JSON.stringify(value)); return; }
  await put(p, JSON.stringify(value), { access: "private", contentType: "application/json", addRandomSuffix: false, allowOverwrite: true });
}
export async function getJson<T>(p: string): Promise<T | null> {
  p = `${NS}/${p}`;
  if (!useBlob) { try { return JSON.parse(await fs.readFile(local(p), "utf8")) as T; } catch { return null; } }
  const r = await get(p, { access: "private", useCache: false });
  if (!r || !r.stream) return null;
  return JSON.parse(await new Response(r.stream).text()) as T;
}
export async function delJson(p: string) {
  p = `${NS}/${p}`;
  if (!useBlob) { await fs.rm(local(p), { force: true }); return; }
  await del(p).catch(() => {});
}
