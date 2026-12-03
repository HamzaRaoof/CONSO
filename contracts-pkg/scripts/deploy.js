// Plain ethers deploy (run: NODE_USE_ENV_PROXY=1 node scripts/deploy.js). Requires `npx hardhat compile` first.
require("dotenv").config();
const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

const art = (n) => require(`../artifacts/contracts/${n}.sol/${n}.json`);

async function main() {
  const provider = new ethers.JsonRpcProvider(process.env.FUJI_RPC);
  const deployer = new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, provider);
  const bal = await provider.getBalance(deployer.address);
  console.log("Deployer:", deployer.address, "balance:", ethers.formatEther(bal), "AVAX");
  if (bal === 0n) throw new Error("Deployer has no test AVAX");

  const deploy = async (name, ...args) => {
    const a = art(name);
    const c = await new ethers.ContractFactory(a.abi, a.bytecode, deployer).deploy(...args);
    await c.waitForDeployment();
    console.log(name, c.target);
    return c;
  };

  const token = await deploy("ConsentryToken");
  const registry = await deploy("OrgRegistry", token.target, ethers.parseEther("1000"));
  const vault = await deploy("ConsentVault");
  const escrow = await deploy("RequestEscrow", token.target, registry.target, vault.target, deployer.address);
  await (await vault.setEscrow(escrow.target)).wait();

  const out = {
    network: "fuji", chainId: 43113, admin: deployer.address, runner: deployer.address,
    ConsentryToken: token.target, OrgRegistry: registry.target, ConsentVault: vault.target, RequestEscrow: escrow.target,
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(path.join(dir, "abi"), { recursive: true });
  fs.writeFileSync(path.join(dir, "fuji.json"), JSON.stringify(out, null, 2));
  for (const n of ["ConsentryToken", "OrgRegistry", "ConsentVault", "RequestEscrow"])
    fs.writeFileSync(path.join(dir, "abi", `${n}.json`), JSON.stringify(art(n).abi, null, 2));
  console.log(out);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
