"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ConnectGate, useCore } from "@/components/core";
import { AccountBadge, Group, Notice, OrgTabs, isAmount, toInt } from "@/components/org";
import { Button, Card, Checkbox, Choice, ErrorState, Field, Input, Row, Screen, SectionTitle, SkeletonCards, Stat, Textarea, TxBanner } from "@/components/ui";
import { createRequest, groupFloor, orgStatus, requestCost, type RequestForm } from "@/lib/conso/client/org";
import { fmt, useAction, useAsync } from "@/lib/hooks";

type OrgStatus = Awaited<ReturnType<typeof orgStatus>>;

/** The most contributors one request can hold. The smallest group is read from the protocol. */
const MAX_CONTRIBUTORS = 200;
const MAX_DAYS = 365;

const FIELDS = [
  { value: "eye pressure", label: "Eye pressure" },
  { value: "age range", label: "Age range" },
  { value: "years since diagnosis", label: "Years since diagnosis" },
];

export default function NewRequestPage() {
  return (
    <ConnectGate title="Create a request" subtitle="Connect your Core wallet to ask contributors for permission.">
      <NewRequest />
    </ConnectGate>
  );
}

function NewRequest() {
  const { address } = useCore();
  const s = useAsync(async () => {
    const [org, floor] = await Promise.all([orgStatus(address ?? undefined), groupFloor()]);
    return { org, floor };
  }, [address]);
  const org = s.data?.org;

  return (
    <Screen title="Create a request" subtitle="Say what you need and why. Contributors decide whether to give permission."
      action={<AccountBadge address={address} />} tabs={<OrgTabs />}>
      {s.loading ? (
        <SkeletonCards count={3} />
      ) : !org ? (
        <ErrorState message={s.error ?? "Something went wrong"} onRetry={s.reload} />
      ) : !org.active ? (
        <Blocked org={org} />
      ) : (
        <RequestFormView org={org} floor={s.data!.floor} />
      )}
    </Screen>
  );
}

function Blocked({ org }: { org: OrgStatus }) {
  const reason =
    org.status === "None" ? "Register your organization before creating a request."
    : org.status === "Pending" ? "Your organization is waiting for verification. Requests open once a Conso admin has verified it and the minimum stake is in place."
    : org.status === "Revoked" ? "This organization has been revoked and can no longer create requests."
    : `Stake at least ${fmt(org.minStake)} CONSO before creating a request.`;
  return (
    <>
      <Notice>{reason}</Notice>
      <Button full href="/org">Go to overview</Button>
    </>
  );
}

function RequestFormView({ org, floor }: { org: OrgStatus; floor: number }) {
  const router = useRouter();
  const a = useAction();
  const [category, setCategory] = useState<RequestForm["category"]>("eye-health");
  const [purpose, setPurpose] = useState("");
  const [fields, setFields] = useState<string[]>(FIELDS.map((f) => f.value));
  const [reward, setReward] = useState("25");
  const [minGroup, setMinGroup] = useState(String(floor));
  const [wanted, setWanted] = useState(String(floor));
  const [days, setDays] = useState("30");
  const [tried, setTried] = useState(false);

  const group = toInt(minGroup);
  const contributors = toInt(wanted);
  const duration = toInt(days);
  const groupOk = group >= floor && group <= MAX_CONTRIBUTORS;
  const errors = {
    purpose: purpose.trim() ? undefined : "Describe what the data will be used for",
    fields: fields.length > 0 ? undefined : "Choose at least one data field",
    reward: isAmount(reward) ? undefined : "Enter a reward greater than 0",
    minGroup: groupOk ? undefined : `Enter a whole number between ${floor} and ${MAX_CONTRIBUTORS}`,
    wanted: contributors >= (groupOk ? group : floor) && contributors <= MAX_CONTRIBUTORS
      ? undefined : `Enter a whole number between ${groupOk ? group : floor} and ${MAX_CONTRIBUTORS}`,
    days: duration >= 1 && duration <= MAX_DAYS ? undefined : `Enter a whole number of days between 1 and ${MAX_DAYS}`,
  };
  const valid = Object.values(errors).every((e) => !e);

  // requestCost needs a well-formed amount and a whole number of contributors.
  const cost = isAmount(reward) && Number.isInteger(contributors) && contributors > 0
    ? requestCost({ reward: reward.trim(), contributorsWanted: contributors })
    : null;
  const short = cost ? Number(org.balance) < Number(cost.total) : false;

  const toggle = (value: string) => (on: boolean) => setFields((p) => (on ? [...p.filter((v) => v !== value), value] : p.filter((v) => v !== value)));

  const submit = () => {
    setTried(true);
    if (!valid || short) return;
    const form: RequestForm = {
      category, purpose: purpose.trim(), fieldsWanted: FIELDS.map((f) => f.value).filter((v) => fields.includes(v)),
      reward: reward.trim(), minGroup: group, contributorsWanted: contributors, durationDays: duration,
    };
    void a.run(async () => { const r = await createRequest(form); router.push("/org/requests"); return r; },
      { pending: "Funding your request… confirm in your wallet. It may ask twice: first the approval, then the request", success: "Request funded. Contributors can now see it." });
  };

  return (
    <>
      <Card className="flex flex-col gap-5">
        <Group label="Category">
          <Choice options={[{ value: "eye-health", label: "Eye health / glaucoma" }]} value={category} onChange={setCategory} />
        </Group>
        <Field label="Purpose" hint="Contributors read this before they decide." error={tried ? errors.purpose : undefined}>
          <Textarea value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={280} disabled={a.pending}
            placeholder="Study of eye-pressure trends in glaucoma patients aged 40–70" />
        </Field>
        <Group label="Data fields wanted" error={errors.fields}>
          <div className="flex flex-col">
            {FIELDS.map((f) => (
              <div key={f.value} className="[&>label]:min-h-11 [&>label]:items-center">
                <Checkbox checked={fields.includes(f.value)} onChange={toggle(f.value)}>{f.label}</Checkbox>
              </div>
            ))}
          </div>
        </Group>
      </Card>

      <Card className="flex flex-col gap-5">
        <Field label="Reward per contributor (CONSO)" error={errors.reward}>
          <Input inputMode="decimal" value={reward} onChange={(e) => setReward(e.target.value)} disabled={a.pending} />
        </Field>
        <Field label="Minimum group size" hint={`Results are only produced for groups at least this large. The protocol minimum is ${floor}.`} error={errors.minGroup}>
          <Input inputMode="numeric" value={minGroup} onChange={(e) => setMinGroup(e.target.value)} disabled={a.pending} />
        </Field>
        <Field label="Contributors wanted" hint={`Minimum ${groupOk ? group : floor}, up to ${MAX_CONTRIBUTORS}.`} error={errors.wanted}>
          <Input inputMode="numeric" value={wanted} onChange={(e) => setWanted(e.target.value)} disabled={a.pending} />
        </Field>
        <Field label="Duration (days)" hint="Contributors can approve until the request expires." error={errors.days}>
          <Input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} disabled={a.pending} />
        </Field>
      </Card>

      <SectionTitle>Cost summary</SectionTitle>
      <Card className="flex flex-col gap-5">
        <Stat label="Total to lock" value={cost ? fmt(cost.total) : "—"} unit="CONSO" />
        <div>
          <Row label="Rewards">{cost ? `${fmt(reward)} × ${contributors} = ${fmt(cost.rewards)} CONSO` : "—"}</Row>
          <Row label="Protocol fee (10%)">{cost ? `${fmt(cost.fee)} CONSO` : "—"}</Row>
          <Row label="Your balance">{fmt(org.balance)} CONSO</Row>
        </div>
        <p className="text-small text-muted">
          Rewards go to contributors only when their data is included in a result. Unused funds are refunded to your account.
        </p>
      </Card>

      {short && cost && (
        <Notice>
          Your balance is {fmt(org.balance)} CONSO and this request locks {fmt(cost.total)} CONSO. Lower the reward or the number of contributors, or add CONSO from the overview.
        </Notice>
      )}

      <TxBanner state={a.state} onRetry={a.retry} onDismiss={a.reset} />
      <Button full loading={a.pending} disabled={short || (tried && !valid)} onClick={submit}>Fund request</Button>
    </>
  );
}
