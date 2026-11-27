const { ethers, network } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deployer:", deployer.address, "balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "AVAX");

  const token = await (await ethers.getContractFactory("ConsoToken")).deploy();
  await token.waitForDeployment();
  const registry = await (await ethers.getContractFactory("OrgRegistry")).deploy(token.target, ethers.parseEther("1000"));
  await registry.waitForDeployment();
  const vault = await (await ethers.getContractFactory("ConsentVault")).deploy();
  await vault.waitForDeployment();
  const escrow = await (await ethers.getContractFactory("RequestEscrow")).deploy(token.target, registry.target, vault.target, deployer.address);
  await escrow.waitForDeployment();
  await (await vault.setEscrow(escrow.target)).wait();

  const out = {
    network: network.name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    admin: deployer.address,
    runner: deployer.address,
    ConsoToken: token.target,
    OrgRegistry: registry.target,
    ConsentVault: vault.target,
    RequestEscrow: escrow.target,
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(path.join(dir, "abi"), { recursive: true });
  fs.writeFileSync(path.join(dir, `${network.name}.json`), JSON.stringify(out, null, 2));
  for (const name of ["ConsoToken", "OrgRegistry", "ConsentVault", "RequestEscrow"]) {
    const art = require(`../artifacts/contracts/${name}.sol/${name}.json`);
    fs.writeFileSync(path.join(dir, "abi", `${name}.json`), JSON.stringify(art.abi, null, 2));
  }
  console.log(out);
}
main().catch((e) => { console.error(e); process.exit(1); });
