import { ethers } from "ethers";
import { authMessage } from "../shared";

/** Call a Consentry API route, signed by the given wallet. */
export async function signedCall(signer: ethers.Signer, method: "POST" | "DELETE", path: string, action: string, subject: string, body: Record<string, unknown> = {}) {
  const ts = Date.now();
  const address = await signer.getAddress();
  const sig = await signer.signMessage(authMessage(action, subject, ts));
  const res = await fetch(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, address, ts, sig }) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error ?? `Request failed (${res.status})`), { status: res.status });
  return json;
}

/** Contract messages, in plain words. */
const PLAIN: Record<string, string> = {
  "request closed": "This request is no longer accepting approvals.",
  "request full": "This request already has all the contributors it needs.",
  "already granted": "You have already approved this request.",
  "not active": "This permission is no longer active.",
  "data deleted": "That data was deleted. Add it again first.",
  "wrong category": "Your vault has no data of the kind this request needs.",
  "group too small": "Not enough contributors have approved yet.",
};

/** Turn a contract revert or a network failure into a short human message. */
export function friendlyError(e: unknown): string {
  const any = e as { reason?: string; shortMessage?: string; info?: { error?: { message?: string } }; message?: string; code?: string | number };
  if (any?.code === "ACTION_REJECTED" || any?.code === 4001) return "You cancelled the request in your wallet.";
  const raw = any?.reason ?? any?.shortMessage ?? any?.info?.error?.message ?? any?.message ?? "";
  if (PLAIN[raw]) return PLAIN[raw];
  if (any?.code === "NETWORK_ERROR" || any?.code === "TIMEOUT" || any?.code === "SERVER_ERROR"
    || /failed to fetch|load failed|network ?error|server response|timeout|missing response/i.test(raw)) {
    return "We couldn't reach the network. Check your connection and try again.";
  }
  if (any?.code === "INSUFFICIENT_FUNDS" || /insufficient funds/i.test(raw)) return "Your vault is still being prepared. Wait a moment and try again.";
  if (!raw || /panic|revert|coalesce|CALL_EXCEPTION|0x[0-9a-f]{8}/i.test(raw) || raw.length > 120) return "That didn't go through. Please try again.";
  return raw;
}
