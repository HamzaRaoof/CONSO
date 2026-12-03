"use client";
import { useState } from "react";
import { addData } from "@/lib/consentry/client/contributor";
import { CATEGORIES, EXPLORER_TX, type CategoryKey, type EyeRecord } from "@/lib/consentry/shared";
import { useAction } from "@/lib/hooks";
import { Assurance, Button, Card, Choice, Field, Icon, Input, ProofLink, Row, Screen, Select, TxBanner } from "@/components/ui";
import { IconWell } from "@/components/contributor";

const AGE_RANGES = ["18-39", "40-49", "50-59", "60-70", "70+"] as const;
const ageLabel = (v: string) => v.replace("-", "–");

type Errors = { eyePressure?: string; ageRange?: string; years?: string };

export default function AddDataPage() {
  const a = useAction();
  const [category, setCategory] = useState<CategoryKey>("eye-health");
  const [eyePressure, setEyePressure] = useState("");
  const [ageRange, setAgeRange] = useState("");
  const [years, setYears] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState<{ record: EyeRecord; txHash: string } | null>(null);

  const validate = (): EyeRecord | null => {
    const e: Errors = {};
    const p = Number(eyePressure);
    if (eyePressure.trim() === "" || !Number.isFinite(p)) e.eyePressure = "Enter your eye pressure in mmHg";
    else if (p < 5 || p > 60) e.eyePressure = "Enter a value between 5 and 60";
    if (!ageRange) e.ageRange = "Choose your age range";
    const y = Number(years);
    if (years.trim() === "" || !Number.isFinite(y)) e.years = "Enter the number of years, or 0 if diagnosed this year";
    else if (!Number.isInteger(y) || y < 0 || y > 60) e.years = "Enter a whole number between 0 and 60";
    setErrors(e);
    return Object.keys(e).length ? null : { eyePressure: p, ageRange, yearsSinceDiagnosis: y };
  };

  const submit = () => {
    const record = validate();
    if (!record) return;
    void a.run(async () => {
      const r = await addData("eye-health", record);
      setDone({ record, txHash: r.txHash });
      return r;
    }, { pending: "Encrypting on your device…", success: "Encrypted on your device" });
  };

  if (done) {
    return (
      <Screen back="/contributor/data">
        <div className="rise flex flex-col gap-4">
          <div className="flex flex-col items-start gap-4">
            <IconWell name="lock" tone="positive" />
            <div>
              <h1 className="text-title font-medium text-ink text-balance">Encrypted on your device</h1>
              <p className="mt-1.5 text-body text-muted">Your readings are now in your vault. Nobody can use them without your permission.</p>
            </div>
          </div>

          <Card>
            <Row label="Category">{CATEGORIES[category].label}</Row>
            <Row label="Eye pressure">{done.record.eyePressure} mmHg</Row>
            <Row label="Age range">{ageLabel(done.record.ageRange)}</Row>
            <Row label="Years since diagnosis">{done.record.yearsSinceDiagnosis}</Row>
          </Card>

          <Card>
            <div className="flex flex-col gap-3">
              <Assurance icon="lock">Your readings stay encrypted, and the key stays on this device.</Assurance>
              <Assurance icon="shield">Only a fingerprint goes on the public record. It reveals nothing about you.</Assurance>
            </div>
            <div className="mt-4 flex min-h-11 items-center border-t border-line pt-3">
              <ProofLink href={EXPLORER_TX + done.txHash}>View the public record</ProofLink>
            </div>
          </Card>

          <div className="mt-2 flex flex-col gap-3">
            <Button full href="/contributor/requests">See requests</Button>
            <Button full variant="ghost" href="/contributor/data">View my data</Button>
          </div>
        </div>
      </Screen>
    );
  }

  return (
    <Screen back title="Add data" subtitle="Choose what to add. It is encrypted before it leaves this device.">
      <Choice<CategoryKey>
        value={category}
        onChange={setCategory}
        options={[
          { value: "eye-health", label: CATEGORIES["eye-health"].label },
          { value: "wearables", label: CATEGORIES.wearables.label, note: "Coming soon", disabled: true },
          { value: "health-survey", label: CATEGORIES["health-survey"].label, note: "Coming soon", disabled: true },
        ]}
      />

      {category === "eye-health" && (
        <Card>
          <div className="flex flex-col gap-5">
            <Field label="Eye pressure (mmHg)" hint="Your most recent reading, between 5 and 60." error={errors.eyePressure}>
              <Input type="number" inputMode="decimal" min={5} max={60} step="0.1" placeholder="e.g. 21" value={eyePressure}
                aria-invalid={!!errors.eyePressure} disabled={a.pending}
                onChange={(e) => { setEyePressure(e.target.value); setErrors((x) => ({ ...x, eyePressure: undefined })); }} />
            </Field>

            <Field label="Age range" error={errors.ageRange}>
              <span className="relative block">
                <Select value={ageRange} aria-invalid={!!errors.ageRange} disabled={a.pending}
                  onChange={(e) => { setAgeRange(e.target.value); setErrors((x) => ({ ...x, ageRange: undefined })); }}>
                  <option value="" disabled>Choose a range</option>
                  {AGE_RANGES.map((v) => <option key={v} value={v}>{ageLabel(v)}</option>)}
                </Select>
                <Icon name="chevron" size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 rotate-90 text-muted" />
              </span>
            </Field>

            <Field label="Years since diagnosis" hint="Whole years. Enter 0 if you were diagnosed this year." error={errors.years}>
              <Input type="number" inputMode="numeric" min={0} max={60} step="1" placeholder="e.g. 4" value={years}
                aria-invalid={!!errors.years} disabled={a.pending}
                onChange={(e) => { setYears(e.target.value); setErrors((x) => ({ ...x, years: undefined })); }} />
            </Field>
          </div>
        </Card>
      )}

      <Assurance>Only you hold the key. Organizations never see your individual readings.</Assurance>

      <TxBanner state={a.state} onRetry={a.retry} onDismiss={a.reset} />

      <Button full loading={a.pending} onClick={submit}>Encrypt and add to vault</Button>
    </Screen>
  );
}
