"use client";
import { useState } from "react";
import { ConnectGate, useCore } from "@/components/core";
import { AccountBadge, Notice, OrgStatusBadge, OrgTabs, isAmount, plainAmount } from "@/components/org";
import { Assurance, Badge, Button, Card, Checkbox, ErrorState, Field, Input, Progress, Row, Screen, SectionTitle, SkeletonCards, Stat, TxBanner } from "@/components/ui";
import { getTestTokens, orgStatus, registerOrg, stake, type OrgForm } from "@/lib/consentry/client/org";
import { fmt, shortAddr, useAction, useAsync } from "@/lib/hooks";

type OrgStatus = Awaited<ReturnType<typeof orgStatus>>;

export default function OrgOverviewPage() {
  return (
    <ConnectGate title="Organization access" subtitle="Connect your Core wallet to register your organization, stake CSTY and ask contributors for permission.">
      <Overview />
    </ConnectGate>
  );
}

function Overview() {
  const { address } = useCore();
  const s = useAsync(() => orgStatus(address ?? undefined), [address]);
  const org = s.data;
  const title = !org || s.loading ? "Your organization" : org.status === "None" ? "Register your organization" : org.name || "Your organization";
  const subtitle = org && !s.loading && org.status === "None"
    ? "Consentry checks every organization before it can ask contributors for permission."
    : undefined;

  return (
    <Screen title={title} subtitle={subtitle} action={<AccountBadge address={address} />} tabs={<OrgTabs />}>
      {s.loading ? (
        <SkeletonCards count={3} />
      ) : !org ? (
        <ErrorState message={s.error ?? "Something went wrong"} onRetry={s.reload} />
      ) : org.status === "None" ? (
        <RegisterForm onDone={s.reload} />
      ) : (
        <Registered org={org} reload={s.reload} />
      )}
    </Screen>
  );
}

/* ---------- register ---------- */

const emptyForm = { name: "", companiesHouse: "", ico: "", contactName: "", contactEmail: "", ethicsRef: "" };

function RegisterForm({ onDone }: { onDone: () => Promise<void> }) {
  const a = useAction();
  const [f, setF] = useState(emptyForm);
  const [accepted, setAccepted] = useState(false);
  const [tried, setTried] = useState(false);
  const set = (k: keyof typeof emptyForm) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  const companiesHouse = f.companiesHouse.trim().toUpperCase();
  const ico = f.ico.trim().toUpperCase();
  const errors = {
    name: f.name.trim() ? undefined : "Enter your organization name",
    companiesHouse: /^[A-Z0-9]{8}$/.test(companiesHouse) ? undefined : "Enter the 8-character Companies House number",
    ico: /^[A-Z]{1,2}\d{6,7}$/.test(ico) ? undefined : "Enter the ICO registration number, like ZA123456",
    contactName: f.contactName.trim() ? undefined : "Enter the contact's name",
    contactEmail: /^\S+@\S+\.\S+$/.test(f.contactEmail.trim()) ? undefined : "Enter a valid email",
    accepted: accepted ? undefined : "Accept the data-use agreement to continue",
  };
  const valid = Object.values(errors).every((e) => !e);
  const show = (e?: string) => (tried ? e : undefined);

  const submit = () => {
    setTried(true);
    if (!valid) return;
    const form: OrgForm = {
      name: f.name.trim(), companiesHouse, ico, contactName: f.contactName.trim(), contactEmail: f.contactEmail.trim(),
      ethicsRef: f.ethicsRef.trim() || undefined, acceptedAgreement: accepted,
    };
    void a.run(async () => { const r = await registerOrg(form); await onDone(); return r; },
      { pending: "Submitting your registration… confirm in your wallet", success: "Registration submitted. A Consentry admin will review it." });
  };

  return (
    <>
      <Card className="flex flex-col gap-5">
        <Field label="Organization name" error={show(errors.name)}>
          <Input value={f.name} onChange={set("name")} placeholder="Meridian Eye Research" autoComplete="organization" disabled={a.pending} />
        </Field>
        <Field label="Companies House number" hint="8 characters, for example 01234567" error={show(errors.companiesHouse)}>
          <Input value={f.companiesHouse} onChange={set("companiesHouse")} placeholder="01234567" maxLength={8} autoCapitalize="characters" autoComplete="off" disabled={a.pending} />
        </Field>
        <Field label="ICO registration number" hint="Format like ZA123456" error={show(errors.ico)}>
          <Input value={f.ico} onChange={set("ico")} placeholder="ZA123456" maxLength={9} autoCapitalize="characters" autoComplete="off" disabled={a.pending} />
        </Field>
        <Field label="Data protection contact name" error={show(errors.contactName)}>
          <Input value={f.contactName} onChange={set("contactName")} placeholder="Full name" autoComplete="name" disabled={a.pending} />
        </Field>
        <Field label="Contact email" error={show(errors.contactEmail)}>
          <Input type="email" inputMode="email" value={f.contactEmail} onChange={set("contactEmail")} placeholder="name@organization.org" autoComplete="email" disabled={a.pending} />
        </Field>
        <Field label="Research ethics approval reference (optional)">
          <Input value={f.ethicsRef} onChange={set("ethicsRef")} placeholder="For example REC 24/LO/0123" autoComplete="off" disabled={a.pending} />
        </Field>
        <div>
          <Checkbox checked={accepted} onChange={setAccepted}>
            We accept the Consentry data-use agreement: results are aggregate only and may be used solely for the stated purpose
          </Checkbox>
          {show(errors.accepted) && <p className="mt-1.5 text-small text-accent">{errors.accepted}</p>}
        </div>
      </Card>

      <Assurance>
        Only your organization name and a fingerprint of these details are stored publicly. The details themselves are kept privately for Consentry&apos;s review.
      </Assurance>

      <TxBanner state={a.state} onRetry={a.retry} onDismiss={a.reset} />
      <Button full loading={a.pending} onClick={submit}>Submit registration</Button>
      <p className="text-center text-small text-muted">Your wallet asks you to confirm twice: once to register, once to sign your details.</p>
    </>
  );
}

/* ---------- registered: status, balance, stake ---------- */

function Registered({ org, reload }: { org: OrgStatus; reload: () => Promise<void> }) {
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await reload(); setRefreshing(false); };
  const canStake = org.status === "Pending" || org.status === "Verified";

  return (
    <>
      <Card className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-small text-muted">Verification status</p>
          <OrgStatusBadge status={org.status} />
        </div>
        <p className="text-body text-ink-soft">
          {org.status === "Pending" && "A Consentry admin is reviewing your details. You can stake CSTY while you wait."}
          {org.status === "Verified" && (org.active
            ? "Your organization is verified and staked. You can ask contributors for permission."
            : "Your organization is verified. Stake CSTY to start posting requests.")}
          {org.status === "Revoked" && "Consentry has revoked this organization. Its stake was forfeited and it can no longer post requests."}
        </p>
        <div>
          <Row label="Connected account">{shortAddr(org.address)}</Row>
          {org.status === "Pending" && (
            <Row label="Review">
              <button type="button" onClick={() => void refresh()} disabled={refreshing} className="min-h-11 font-medium underline underline-offset-4 disabled:opacity-40">
                {refreshing ? "Checking…" : "Check again"}
              </button>
            </Row>
          )}
        </div>
      </Card>

      {org.active && <Button full icon="plus" href="/org/requests/new">Create a request</Button>}

      {org.status === "Verified" && !org.active && (
        <Notice>Staking is required before posting requests. Stake at least {fmt(org.minStake)} CSTY below.</Notice>
      )}

      {canStake && <Funds org={org} reload={reload} />}
    </>
  );
}

function Funds({ org, reload }: { org: OrgStatus; reload: () => Promise<void> }) {
  const a = useAction();
  const shortfall = Number(org.minStake) - Number(org.stake);
  const suggested = shortfall > 0 && Number(org.stake) > 0 ? String(shortfall) : plainAmount(org.minStake);
  const [typed, setTyped] = useState<string | null>(null);
  const amount = typed ?? suggested;
  const amountOk = isAmount(amount);
  const short = amountOk && Number(amount) > Number(org.balance);

  const faucet = () => void a.run(async () => { const r = await getTestTokens(); await reload(); return r; },
    { pending: "Adding test CSTY… confirm in your wallet", success: "Test CSTY added to your balance." });
  const doStake = () => {
    const v = amount.trim();
    void a.run(async () => { const r = await stake(v); setTyped(null); await reload(); return r; },
      { pending: "Staking CSTY… your wallet may ask you to confirm twice: first the approval, then the stake", success: `${fmt(v)} CSTY staked.` });
  };

  return (
    <>
      <SectionTitle>Balance and stake</SectionTitle>
      <Card className="flex flex-col gap-5">
        <Stat label="CSTY balance" value={fmt(org.balance)} unit="CSTY" />
        <Progress value={Number(org.stake)} max={Number(org.minStake)} label={`${fmt(org.stake)} of ${fmt(org.minStake)} CSTY staked`} />
        <div>
          <Row label="Staked">{fmt(org.stake)} CSTY</Row>
          <Row label="Minimum stake">{fmt(org.minStake)} CSTY</Row>
        </div>
      </Card>

      <TxBanner state={a.state} onRetry={a.retry} onDismiss={a.reset} />

      <Card className="flex flex-col gap-4">
        <Field label="Amount to stake" hint={short ? undefined : "The stake is held while your organization is active. It is forfeited if Consentry revokes the organization."}
          error={!amountOk ? "Enter an amount greater than 0" : short ? "This is more than your CSTY balance. Get test CSTY first." : undefined}>
          <Input inputMode="decimal" value={amount} onChange={(e) => setTyped(e.target.value)} disabled={a.pending} aria-label="Amount to stake in CSTY" />
        </Field>
        <Button full variant={org.active ? "ghost" : "primary"} disabled={!amountOk || short || a.pending} onClick={doStake}>
          Stake CSTY
        </Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-body font-medium text-ink">Test CSTY</p>
          <Badge>Demo only</Badge>
        </div>
        <p className="text-small text-muted">Adds 5,000 test CSTY to this account. Available once per hour.</p>
        <Button full variant="ghost" disabled={a.pending} onClick={faucet}>Get test CSTY</Button>
      </Card>
    </>
  );
}
