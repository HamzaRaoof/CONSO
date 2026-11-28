import { ethers } from "ethers";

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Encrypt a record on the device with a fresh AES-256-GCM key. */
export async function encryptRecord(record: unknown) {
  const key = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const salt = ethers.hexlify(crypto.getRandomValues(new Uint8Array(32)));
  const k = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(record))));
  const ciphertext = b64(ct);
  return { ciphertext, iv: b64(iv), key: b64(key), salt, commitment: commitmentOf(salt, ciphertext) };
}

/** Salted hash stored on-chain; reveals nothing about the record. */
export const commitmentOf = (salt: string, ciphertext: string) =>
  ethers.solidityPackedKeccak256(["bytes32", "bytes32"], [salt, ethers.id(ciphertext)]);

export { b64, unb64 };
