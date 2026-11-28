import { ethers } from "ethers";
import { authMessage } from "../shared";

/** Call a Conso API route, signed by the given wallet. */
export async function signedCall(signer: ethers.Signer, method: "POST" | "DELETE", path: string, action: string, subject: string, body: Record<string, unknown> = {}) {
  const ts = Date.now();
  const address = await signer.getAddress();
  const sig = await signer.signMessage(authMessage(action, subject, ts));
  const res = await fetch(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, address, ts, sig }) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json;
}

/** Turn a contract revert into a short human message. */
export function friendlyError(e: unknown): string {
  const any = e as { reason?: string; shortMessage?: string; info?: { error?: { message?: string } }; message?: string; code?: string };
  if (any?.code === "ACTION_REJECTED") return "You cancelled the request in your wallet.";
  return any?.reason ?? any?.shortMessage ?? any?.info?.error?.message ?? any?.message ?? "Something went wrong";
}
