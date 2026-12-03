"use client";
import { Badge, Icon, TabBar, type IconName, type Tab, type Tone } from "@/components/ui";
import type { RequestView } from "@/lib/consentry/client/contributor";
import { shortAddr } from "@/lib/hooks";

const tabs: Tab[] = [
  { href: "/org", label: "Overview", icon: "building" },
  { href: "/org/requests", label: "Requests", icon: "inbox" },
  { href: "/org/requests/new", label: "New request", icon: "plus" },
];

/** Bottom navigation for the organization area. */
export function OrgTabs() {
  return <TabBar tabs={tabs} />;
}

export type OrgStatusName = "None" | "Pending" | "Verified" | "Revoked";

export function OrgStatusBadge({ status }: { status: OrgStatusName }) {
  if (status === "Verified") return <Badge tone="positive" icon="shield">Verified</Badge>;
  if (status === "Pending") return <Badge tone="warn" icon="clock">Pending verification</Badge>;
  if (status === "Revoked") return <Badge tone="accent" icon="alert">Revoked</Badge>;
  return <Badge>Not registered</Badge>;
}

const requestTones: Record<RequestView["status"], { tone: Tone; icon?: IconName }> = {
  Collecting: { tone: "warn", icon: "users" },
  Ready: { tone: "positive", icon: "check" },
  Running: { tone: "warn", icon: "clock" },
  Completed: { tone: "positive", icon: "check" },
  Cancelled: { tone: "neutral" },
  Expired: { tone: "neutral", icon: "clock" },
};

export function RequestStatusBadge({ status }: { status: RequestView["status"] }) {
  const t = requestTones[status] ?? { tone: "neutral" as Tone };
  return <Badge tone={t.tone} icon={t.icon}>{status}</Badge>;
}

/** The connected account, shown in the screen header. */
export function AccountBadge({ address }: { address: string | null }) {
  if (!address) return null;
  return <Badge icon="wallet">{shortAddr(address)}</Badge>;
}

/** An inline notice inside a screen: a requirement, a warning or a plain explanation. */
export function Notice({ tone = "warn", icon = "alert", children }: { tone?: Tone; icon?: IconName; children: React.ReactNode }) {
  const tones: Record<Tone, string> = {
    neutral: "border-line-soft bg-tint text-ink-soft",
    warn: "border-warn/30 bg-warn-soft text-warn",
    accent: "border-accent/40 bg-accent-soft text-accent",
    positive: "border-positive/30 bg-positive-soft text-positive",
  };
  return (
    <div className={`flex items-start gap-3 rounded-card border p-4 text-small ${tones[tone]}`}>
      <Icon name={icon} size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 break-words">{children}</div>
    </div>
  );
}

/** A labelled group of controls (checkboxes, option tiles) that cannot sit inside a single <label>. */
export function Group({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-small font-medium text-ink-soft">{label}</p>
      {children}
      {error ? <p className="mt-1.5 text-small text-accent">{error}</p> : hint ? <p className="mt-1.5 text-small text-muted">{hint}</p> : null}
    </div>
  );
}

/** "1000.0" -> "1000": chain amounts as plain input values. */
export const plainAmount = (s: string) => (s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s);
/** A positive decimal amount the chain can accept (up to 18 decimal places). */
export const isAmount = (s: string) => /^\d+(\.\d{1,18})?$/.test(s.trim()) && Number(s) > 0;
/** Whole number from an input, or NaN. */
export const toInt = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);
