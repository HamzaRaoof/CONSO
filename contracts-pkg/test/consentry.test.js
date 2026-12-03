const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

const E = (n) => ethers.parseEther(String(n));
const CAT = ethers.id("eye-health");
const OTHER = ethers.id("wearables");

async function setup() {
  const [admin, runner, org, c1, c2, c3, c4, stranger] = await ethers.getSigners();
  const token = await (await ethers.getContractFactory("ConsentryToken")).deploy();
  const registry = await (await ethers.getContractFactory("OrgRegistry")).deploy(token.target, E(1000));
  const vault = await (await ethers.getContractFactory("ConsentVault")).deploy();
  const escrow = await (await ethers.getContractFactory("RequestEscrow")).deploy(token.target, registry.target, vault.target, runner.address);
  await vault.setEscrow(escrow.target);
  return { admin, runner, org, c1, c2, c3, c4, stranger, token, registry, vault, escrow };
}

async function activeOrg(s) {
  await s.token.connect(s.org).faucet();
  await s.registry.connect(s.org).register("Meridian Eye Research", ethers.id("docs"));
  await s.registry.verify(s.org.address);
  await s.token.connect(s.org).approve(s.registry.target, E(1000));
  await s.registry.connect(s.org).stake(E(1000));
}

async function newRequest(s, max = 3) {
  await s.token.connect(s.org).approve(s.escrow.target, E(10000));
  await s.escrow.connect(s.org).createRequest("Eye pressure study", CAT, "pressure,age,years", ethers.id("avg"), E(25), 3, max, 30 * 86400);
  return (await s.escrow.requestCount()) - 1n;
}

async function contribute(s, signer, id, cat = CAT) {
  await s.vault.connect(signer).addData(ethers.id("c" + signer.address), cat);
  const items = await s.vault.itemsOf(signer.address);
  await s.vault.connect(signer).grantConsent(id, items[items.length - 1].id);
}

describe("Consentry", () => {
  it("blocks unverified and unstaked organizations", async () => {
    const s = await setup();
    await s.token.connect(s.org).faucet();
    await s.token.connect(s.org).approve(s.escrow.target, E(10000));
    const args = ["p", CAT, "f", ethers.id("q"), E(25), 3, 3, 86400];
    await expect(s.escrow.connect(s.org).createRequest(...args)).to.be.revertedWith("org not verified or not staked");
    await s.registry.connect(s.org).register("Org", ethers.id("d"));
    await s.registry.verify(s.org.address);
    await expect(s.escrow.connect(s.org).createRequest(...args)).to.be.revertedWith("org not verified or not staked");
    await expect(s.registry.connect(s.stranger).verify(s.org.address)).to.be.reverted;
  });

  it("enforces the minimum group floor", async () => {
    const s = await setup(); await activeOrg(s);
    await s.token.connect(s.org).approve(s.escrow.target, E(10000));
    await expect(s.escrow.connect(s.org).createRequest("p", CAT, "f", ethers.id("q"), E(25), 2, 3, 86400)).to.be.revertedWith("group too small");
  });

  it("runs the full flow: fund, consent, compute, pay, fee, refund", async () => {
    const s = await setup(); await activeOrg(s);
    const id = await newRequest(s, 4); // funded for 4, only 3 join
    const orgAfterFunding = await s.token.balanceOf(s.org.address);
    expect(await s.token.balanceOf(s.escrow.target)).to.equal(E(110));

    await contribute(s, s.c1, id); await contribute(s, s.c2, id);
    await expect(s.escrow.connect(s.org).requestRun(id)).to.be.revertedWith("group too small");
    await contribute(s, s.c3, id);
    await expect(s.escrow.connect(s.runner).complete(id, ethers.id("r"), "avg 21.4")).to.be.revertedWith("run not requested");
    await s.escrow.connect(s.org).requestRun(id);
    await expect(contribute(s, s.c4, id)).to.be.revertedWith("request closed");
    await expect(s.escrow.connect(s.stranger).complete(id, ethers.id("r"), "x")).to.be.revertedWith("not runner");

    const treasuryBefore = await s.token.balanceOf(s.admin.address);
    await s.escrow.connect(s.runner).complete(id, ethers.id("r"), "Average eye pressure: 21.4 mmHg across 3 contributors");

    for (const c of [s.c1, s.c2, s.c3]) {
      expect(await s.token.balanceOf(c.address)).to.equal(E(25));
      const u = await s.escrow.usageOf(c.address);
      expect(u.length).to.equal(1); expect(u[0].org).to.equal(s.org.address);
    }
    expect((await s.token.balanceOf(s.admin.address)) - treasuryBefore).to.equal(E(7.5));
    expect((await s.token.balanceOf(s.org.address)) - orgAfterFunding).to.equal(E(27.5));
    expect(await s.token.balanceOf(s.escrow.target)).to.equal(0n);
    const r = await s.escrow.getRequest(id);
    expect(r.status).to.equal(1n); expect(r.cohort).to.equal(3n);
    await expect(s.escrow.connect(s.runner).complete(id, ethers.id("r"), "x")).to.be.revertedWith("not collecting");
  });

  it("revoking before the run removes the contributor and blocks the run", async () => {
    const s = await setup(); await activeOrg(s);
    const id = await newRequest(s);
    for (const c of [s.c1, s.c2, s.c3]) await contribute(s, c, id);
    await s.vault.connect(s.c2).revokeConsent(id);
    expect(await s.vault.consentCount(id)).to.equal(2n);
    await expect(s.escrow.connect(s.org).requestRun(id)).to.be.revertedWith("group too small");
    expect((await s.vault.getConsent(id, s.c2.address)).status).to.equal(2n);
    // revoked contributor can re-grant; others unaffected
    const items = await s.vault.itemsOf(s.c2.address);
    await s.vault.connect(s.c2).grantConsent(id, items[0].id);
    expect(await s.vault.consentCount(id)).to.equal(3n);
    expect((await s.vault.consentsOf(s.c2.address)).length).to.equal(1);
  });

  it("revoking after run was requested stops payout to that contributor", async () => {
    const s = await setup(); await activeOrg(s);
    const id = await newRequest(s, 4);
    for (const c of [s.c1, s.c2, s.c3, s.c4]) await contribute(s, c, id);
    await s.escrow.connect(s.org).requestRun(id);
    await s.vault.connect(s.c4).revokeConsent(id);
    await s.escrow.connect(s.runner).complete(id, ethers.id("r"), "ok");
    expect(await s.token.balanceOf(s.c4.address)).to.equal(0n);
    expect(await s.token.balanceOf(s.c1.address)).to.equal(E(25));
    await s.vault.connect(s.c1).revokeConsent(id); // post-completion revoke still recorded
    expect((await s.vault.getConsent(id, s.c1.address)).status).to.equal(2n);
  });

  it("rejects wrong category, deleted data, double grant, other people's data, full requests", async () => {
    const s = await setup(); await activeOrg(s);
    const id = await newRequest(s);
    await s.vault.connect(s.c1).addData(ethers.id("a"), OTHER);
    await expect(s.vault.connect(s.c1).grantConsent(id, 0)).to.be.revertedWith("wrong category");
    await expect(s.vault.connect(s.c2).grantConsent(id, 0)).to.be.revertedWith("not owner");
    await s.vault.connect(s.c1).addData(ethers.id("b"), CAT);
    await s.vault.connect(s.c1).deleteData(1);
    await expect(s.vault.connect(s.c1).grantConsent(id, 1)).to.be.revertedWith("data deleted");
    await contribute(s, s.c1, id);
    await expect(s.vault.connect(s.c1).grantConsent(id, 2)).to.be.revertedWith("already granted");
    await contribute(s, s.c2, id); await contribute(s, s.c3, id);
    await expect(contribute(s, s.c4, id)).to.be.revertedWith("request full");
    await expect(s.vault.connect(s.c4).grantConsent(99, 5)).to.be.revertedWith("request closed");
  });

  it("cancel refunds in full; expiry closes the request", async () => {
    const s = await setup(); await activeOrg(s);
    const id = await newRequest(s);
    const before = await s.token.balanceOf(s.org.address);
    await expect(s.escrow.connect(s.stranger).cancel(id)).to.be.revertedWith("not allowed");
    await time.increase(31 * 86400);
    await expect(contribute(s, s.c1, id)).to.be.revertedWith("request closed");
    await s.escrow.connect(s.stranger).cancel(id);
    expect((await s.token.balanceOf(s.org.address)) - before).to.equal(E(82.5));
  });

  it("admin revoke slashes the stake and deactivates the organization", async () => {
    const s = await setup(); await activeOrg(s);
    const before = await s.token.balanceOf(s.admin.address);
    await s.registry.revoke(s.org.address);
    expect((await s.token.balanceOf(s.admin.address)) - before).to.equal(E(1000));
    expect(await s.registry.isActive(s.org.address)).to.equal(false);
    await s.token.connect(s.org).approve(s.escrow.target, E(1000));
    await expect(s.escrow.connect(s.org).createRequest("p", CAT, "f", ethers.id("q"), E(25), 3, 3, 86400)).to.be.reverted;
    expect((await s.registry.getOrgs()).length).to.equal(1);
  });

  it("unstaking below the minimum deactivates", async () => {
    const s = await setup(); await activeOrg(s);
    await s.registry.connect(s.org).unstake(E(1));
    expect(await s.registry.isActive(s.org.address)).to.equal(false);
  });
});
