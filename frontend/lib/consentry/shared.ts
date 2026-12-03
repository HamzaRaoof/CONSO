import { ethers } from "ethers";
import addresses from "./abi/addresses.json";
import tokenAbi from "./abi/ConsentryToken.json";
import registryAbi from "./abi/OrgRegistry.json";
import vaultAbi from "./abi/ConsentVault.json";
import escrowAbi from "./abi/RequestEscrow.json";

export const CHAIN_ID = 43113;
export const CHAIN_ID_HEX = "0xa869";
export const RPC_URL = "https://api.avax-test.network/ext/bc/C/rpc";
export const EXPLORER_TX = "https://testnet.snowtrace.io/tx/";
export const ADDR = addresses;

export const CATEGORIES = {
  "eye-health": { label: "Eye health / glaucoma", id: ethers.id("eye-health") },
  wearables: { label: "Wearables", id: ethers.id("wearables") },
  "health-survey": { label: "General health survey", id: ethers.id("health-survey") },
} as const;
export type CategoryKey = keyof typeof CATEGORIES;
export const categoryLabel = (id: string) =>
  Object.values(CATEGORIES).find((c) => c.id === id)?.label ?? "Other";

export const readProvider = () => new ethers.JsonRpcProvider(RPC_URL, CHAIN_ID, { staticNetwork: true });

/**
 * The public RPC answers from nodes that can trail each other by a block or two.
 * After a transaction is mined, wait until the network is two blocks past it so the
 * next read (or the next transaction's estimate) sees its effect.
 */
export async function settled(r: ethers.TransactionReceipt) {
  const p = readProvider();
  for (let i = 0; i < 16 && (await p.getBlockNumber().catch(() => 0)) < r.blockNumber + 2; i++) await new Promise((res) => setTimeout(res, 500));
  return r;
}

export function contracts(runner: ethers.ContractRunner) {
  return {
    token: new ethers.Contract(ADDR.ConsentryToken, tokenAbi, runner),
    registry: new ethers.Contract(ADDR.OrgRegistry, registryAbi, runner),
    vault: new ethers.Contract(ADDR.ConsentVault, vaultAbi, runner),
    escrow: new ethers.Contract(ADDR.RequestEscrow, escrowAbi, runner),
  };
}

/** Message signed by a wallet to authorise an off-chain API call. */
export const authMessage = (action: string, subject: string, ts: number) => `consentry|${action}|${subject}|${ts}`;

export type EyeRecord = { eyePressure: number; ageRange: string; yearsSinceDiagnosis: number };
