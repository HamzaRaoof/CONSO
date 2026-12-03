// Live end-to-end check on Fuji with throwaway wallets (run: NODE_USE_ENV_PROXY=1 node scripts/smoke.js)
require("dotenv").config();
const { ethers } = require("ethers");
const d = require("../deployments/fuji.json");
const abi = (n) => require(`../deployments/abi/${n}.json`);
const E = ethers.parseEther;

(async () => {
  const p = new ethers.JsonRpcProvider(process.env.FUJI_RPC);
  const admin = new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, p);
  const mk = () => ethers.Wallet.createRandom().connect(p);
  const org = mk(), cs = [mk(), mk(), mk()];
  let nonce = await p.getTransactionCount(admin.address);
  await Promise.all([org, ...cs].map((w) => admin.sendTransaction({ to: w.address, value: E("0.0005"), nonce: nonce++ }).then((t) => t.wait())));

  const c = (n, s) => new ethers.Contract(d[n], abi(n), s);
  const w = async (tx) => (await tx).wait();
  const CAT = ethers.id("eye-health");

  await w(c("ConsentryToken", org).faucet());
  await w(c("OrgRegistry", org).register("Meridian Eye Research (seed)", ethers.id("seed-docs")));
  await w(c("OrgRegistry", admin).verify(org.address));
  await w(c("ConsentryToken", org).approve(d.OrgRegistry, E("1000")));
  await w(c("OrgRegistry", org).stake(E("1000")));
  await w(c("ConsentryToken", org).approve(d.RequestEscrow, E("1000")));
  const esc = c("RequestEscrow", org);
  const id = await esc.requestCount();
  await w(esc.createRequest("Study of eye-pressure trends in glaucoma patients aged 40-70", CAT, "eye pressure, age range, years since diagnosis", ethers.id("avg-eye-pressure-v1"), E("25"), 3, 3, 30 * 86400));
  for (const s of cs) {
    const v = c("ConsentVault", s);
    const rc = await w(v.addData(ethers.id("seed" + s.address), CAT));
    const dataId = v.interface.parseLog(rc.logs[0]).args.dataId;
    await w(v.grantConsent(id, dataId));
  }
  await w(esc.requestRun(id));
  const rc = await w(c("RequestEscrow", admin).complete(id, ethers.id("result"), "Average eye pressure: 21.4 mmHg across 3 contributors"));
  const r = await esc.getRequest(id);
  console.log("request", id.toString(), "status", r.status.toString(), "cohort", r.cohort.toString(), "tx", rc.hash);
  for (const s of cs) console.log("contributor", s.address, "CSTY", ethers.formatEther(await c("ConsentryToken", p).balanceOf(s.address)), "usage", (await esc.usageOf(s.address)).length);
  console.log("admin AVAX left", ethers.formatEther(await p.getBalance(admin.address)));
})().catch((e) => { console.error("FAILED", e.shortMessage || e.message); process.exit(1); });
