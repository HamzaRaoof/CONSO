# Conso demo video: narration script

Video file: `conso-demo.mp4` (1920×1080, about 4 minutes 5 seconds, burned-in subtitles).

The demo scenes are screen recordings of the real app sending real transactions on the Avalanche Fuji testnet, against a fresh copy of the contracts deployed for the recording. Organization and admin actions were signed by an automated signer in place of Core's confirmation prompts; this is stated on screen. Waiting time is shortened and some sections are sped up. The voice is synthetic.

## 0:00  Opening

This is Conso. A digital data bank, where your health data is used only with your permission, and you are rewarded every time.

## 0:08  The problem

Medical researchers and AI teams need real patient data. Patients are the ones who create it. But today, they have no say in where it goes, and no share in its value. And the most useful data is also the most personal. Take a glaucoma patient. Their eye readings could help research, but sharing them means trusting someone with both the data and their identity.

## 0:32  The idea

Conso works like a bank, for your data. It makes three promises. It is private. There is no sign-up, and your data is encrypted on your own phone. You are in control. Every single use needs your approval, and you can take it back. And you are rewarded. Tokens arrive automatically, with a public record of each use.

## 0:52  Demo: create a vault and add data

Here is the real app, running live on the Avalanche Fuji test network. A contributor opens a link on their phone, and taps once to create an anonymous vault. No name, no email, and no wallet to install. They add a reading. Here, an eye pressure measurement. It is encrypted on the phone, and only a fingerprint of it is written to the blockchain.

## 1:15  Demo: the organization registers

Now the other side. A research organization connects with Core, Avalanche’s own wallet, and registers with its company details. Only a fingerprint of those details is stored publicly.

## 1:27  Demo: the admin verifies

A Conso admin reviews those details. The app confirms that they match the public record. The admin then verifies the organization on-chain.

## 1:38  Demo: stake and fund a request

The organization then stakes tokens, which it loses if it ever misuses data. Finally, it posts a request. It states what data it wants, why, and the reward for each contributor. The full payment is locked in a smart contract.

## 1:53  Demo: the contributor approves

Back on the phone, the contributor sees exactly who is asking, and why. The request comes from a verified organization, and their data will only ever be used as part of a group. They approve with one tap. Two more contributors do the same.

## 2:09  Demo: run the calculation

With three approvals, the organization can run its calculation. It receives one combined result: the average eye pressure across the group. It never sees any individual’s readings.

## 2:21  Demo: reward, usage log and revoke

The moment the result is posted, the contract pays every contributor. The balance shows 25 CONSO tokens, and the activity log records who used the data, and for what purpose, with a link to the proof on the blockchain. And if they change their mind, they can revoke permission at any time.

## 2:40  How it is built

Under the hood, there are four smart contracts on Avalanche: the reward token, a registry of verified organizations, a consent vault, and an escrow that holds payments and releases rewards. The app is a mobile web app, built with Next.js and hosted on Vercel. The data itself never goes on the blockchain. Only the rules, the money, and the audit trail do.

## 3:04  Wallets

We use two kinds of wallet, on purpose. Organizations and admins are accountable, so they sign every action with Core. Contributors get a fresh wallet, created silently inside the app, so they stay anonymous and never pay network fees.

## 3:19  Why Avalanche

Avalanche is what makes this practical. Fees are tiny, so small rewards make sense. Transactions confirm in a couple of seconds, so it feels like a normal app. And in the future, Avalanche lets us run our own chain, where only verified organizations can transact.

## 3:37  What is simplified

This is a hackathon prototype, so some parts are simplified. The calculation runs on a server we operate, rather than inside a secure enclave. Rewards are visible on the public chain. Company documents are recorded, but not truly verified. And the demo data is synthetic. Those are our next steps.

## 3:57  Close

Conso. Your health data, your permission, your reward. The live app and the code are linked on screen. Thank you.
