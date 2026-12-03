// Hand the registry admin role to another wallet and send test AVAX to demo wallets.
// usage: NODE_USE_ENV_PROXY=1 node scripts/set-admin.js <orgAddress> <adminAddress>
require("dotenv").config({ quiet: true });
const { ethers } = require("ethers");
const d = require("../deployments/fuji.json");
(async () => {
  const [org, adm] = process.argv.slice(2).map((a) => ethers.getAddress(a));
  const p = new ethers.JsonRpcProvider(process.env.FUJI_RPC, 43113, { staticNetwork: true });
  const w = new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, p);
  for (const to of [org, adm]) if ((await p.getBalance(to)) < ethers.parseEther("0.02")) await (await w.sendTransaction({ to, value: ethers.parseEther("0.03") })).wait();
  const reg = new ethers.Contract(d.OrgRegistry, require("../deployments/abi/OrgRegistry.json"), w);
  if ((await reg.owner()).toLowerCase() !== adm.toLowerCase()) await (await reg.transferOwnership(adm)).wait();
  await new Promise((r) => setTimeout(r, 3000));
  console.log("registry owner:", await reg.owner());
  for (const a of [org, adm, w.address]) console.log(a, ethers.formatEther(await p.getBalance(a)), "AVAX");
})().catch((e) => { console.error("FAILED", e.shortMessage || e.message); process.exit(1); });
