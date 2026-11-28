import { put, get, del } from "@vercel/blob";

/** Private JSON storage on Vercel Blob. */
export async function putJson(path: string, value: unknown) {
  await put(path, JSON.stringify(value), { access: "private", contentType: "application/json", addRandomSuffix: false, allowOverwrite: true });
}
export async function getJson<T>(path: string): Promise<T | null> {
  const r = await get(path, { access: "private", useCache: false });
  if (!r || !r.stream) return null;
  return JSON.parse(await new Response(r.stream).text()) as T;
}
export async function delJson(path: string) { await del(path).catch(() => {}); }
