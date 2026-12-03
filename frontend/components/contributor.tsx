"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { RequestView } from "@/lib/consentry/client/contributor";
import { daysLeft, fmt, fmtDate } from "@/lib/hooks";
import { Assurance, Badge, Button, Card, Icon, LinkCard, Progress, ProofLink, Spinner, TabBar, type Tab, type Tone } from "@/components/ui";

/* ---------- shapes returned by the contributor client ---------- */

export type DataItem = { id: string; category: string; categoryId: string; addedAt: Date };
export type PermissionView = {
  requestId: string; orgName: string; purpose: string; grantedAt: Date; expiresAt: Date; status: "Active" | "Revoked" | "Expired";
};
export type UsageView = {
  requestId: string; orgName: string; category: string; purpose: string; reward: string; date: Date; proofUrl?: string;
};

/* ---------- helpers ---------- */

export const isOpen = (r: Pick<RequestView, "status">) => r.status === "Collecting" || r.status === "Ready";

/** "Study of X" reads better mid-sentence as "study of X"; acronyms are left alone. */
export const lowerFirst = (s: string) => (s.length > 1 && s[1] === s[1].toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s);

export function daysLeftLabel(d: Date) {
  const n = daysLeft(d);
  if (d.getTime() <= Date.now()) return "Ended";
  return n <= 1 ? "Ends within a day" : `${n} days left`;
}

/** Requests declined on this device. Declining records nothing publicly; approving stays possible from the request. */
const DECLINED = "consentry.declined";
export const declinedIds = (): string[] => { try { return JSON.parse(localStorage.getItem(DECLINED) ?? "[]"); } catch { return []; } };
export const markDeclined = (id: string) => {
  try { localStorage.setItem(DECLINED, JSON.stringify([...new Set([...declinedIds(), id])])); } catch { /* storage unavailable */ }
};

/** The cap the progress bar counts towards: the minimum group, then the full group once that is passed. */
export const approvalCap = (r: Pick<RequestView, "approvals" | "minGroup" | "contributorsWanted">) =>
  r.approvals > r.minGroup ? Math.max(r.contributorsWanted, r.approvals) : r.minGroup;

const statusTone: Record<RequestView["status"], Tone> = {
  Collecting: "warn", Ready: "positive", Running: "accent", Completed: "positive", Cancelled: "neutral", Expired: "neutral",
};
const statusLabel: Record<RequestView["status"], string> = {
  Collecting: "Collecting approvals", Ready: "Ready", Running: "In progress", Completed: "Completed", Cancelled: "Cancelled", Expired: "Expired",
};

export function RequestStatusBadge({ status }: { status: RequestView["status"] }) {
  return <Badge tone={statusTone[status]}>{statusLabel[status]}</Badge>;
}

export function MyPermissionBadge({ permission }: { permission: RequestView["myPermission"] }) {
  if (permission === "Active") return <Badge tone="positive" icon="check">You approved</Badge>;
  if (permission === "Revoked") return <Badge tone="accent">You revoked</Badge>;
  return null;
}

export function PermissionStatusBadge({ status }: { status: PermissionView["status"] }) {
  return <Badge tone={status === "Active" ? "positive" : status === "Revoked" ? "accent" : "neutral"}>{status}</Badge>;
}

/* ---------- navigation ---------- */

const tabs: Tab[] = [
  { href: "/contributor", label: "Home", icon: "home" },
  { href: "/contributor/requests", label: "Requests", icon: "inbox" },
  { href: "/contributor/data", label: "My data", icon: "data" },
  { href: "/contributor/permissions", label: "Permissions", icon: "shield" },
  { href: "/contributor/activity", label: "Activity", icon: "clock" },
];

export function ContributorTabs() {
  return <TabBar tabs={tabs} />;
}

/** Quiet text link with a full-height touch target, for section headers. */
export function QuietLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 min-w-11 items-center justify-center text-small font-medium text-ink-soft underline underline-offset-4">
      {children}
    </Link>
  );
}

/** Header action that refetches the screen's data. */
export function RefreshButton({ onRefresh, busy }: { onRefresh: () => void; busy?: boolean }) {
  return (
    <button type="button" onClick={onRefresh} disabled={busy}
      className="inline-flex h-11 items-center gap-2 rounded-pill border border-line-soft bg-tint px-4 text-small font-medium text-ink active:bg-line-soft disabled:opacity-60">
      {busy && <Spinner size={14} />}Refresh
    </button>
  );
}

/* ---------- request card ---------- */

/** One request, as shown on Home and the Requests list. `quiet` is the compact form for past requests. */
export function RequestCard({ request: r, quiet, onDecline }: { request: RequestView; quiet?: boolean; onDecline?: (id: string) => void }) {
  const cap = approvalCap(r);
  const href = `/contributor/requests/${r.id}`;
  const [declined, setDeclined] = useState(false);
  // Read the device after mount so the first render matches the server.
  useEffect(() => { setDeclined(declinedIds().includes(r.id)); }, [r.id]);
  const undecided = !quiet && isOpen(r) && r.myPermission !== "Active";
  const decline = () => { markDeclined(r.id); setDeclined(true); onDecline?.(r.id); };

  return (
    <div className="flex flex-col gap-2">
    <LinkCard href={href} className={quiet ? "opacity-80" : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-words text-small font-medium text-ink-soft">{r.orgName}</span>
        {r.verified && <Badge tone="positive" icon="check">Verified</Badge>}
      </div>

      <p className={quiet ? "mt-2 break-words text-body text-ink" : "mt-3 break-words text-lead font-medium text-ink"}>{r.purpose}</p>

      {!quiet && (
        <>
          <p className="mt-2 break-words text-small text-muted">Data wanted: {r.fieldsWanted.join(", ")}</p>

          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="tabular text-heading font-medium text-accent">
              {fmt(r.reward)} <span className="text-small font-normal tracking-normal text-muted">CSTY reward</span>
            </p>
            <span className="text-small text-muted">{daysLeftLabel(r.expiresAt)}</span>
          </div>

          <div className="mt-4">
            <Progress value={r.approvals} max={cap} label={`${r.approvals} of ${cap} approved`} />
          </div>

          <div className="mt-4">
            <Assurance icon="users">Your data is only used in groups of {r.minGroup} or more</Assurance>
          </div>
        </>
      )}

      {quiet && r.status === "Completed" && r.result && <p className="mt-2 break-words text-small text-muted">{r.result}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <RequestStatusBadge status={r.status} />
        <MyPermissionBadge permission={r.myPermission} />
        {undecided && declined && <Badge>You declined</Badge>}
        {quiet && <span className="tabular ml-auto text-small text-muted">{fmt(r.reward)} CSTY</span>}
      </div>
    </LinkCard>

    {/* Approve opens the request, where the permission is read and confirmed. Ghost-styled so a list never shows several white pills. */}
    {undecided && (
      <div className="flex gap-2">
        <div className="flex-1"><Button full size="sm" variant="ghost" href={href}>{declined ? "Review again" : "Approve"}<Icon name="chevron" size={16} /></Button></div>
        {!declined && <div className="flex-1"><Button full size="sm" variant="ghost" onClick={decline}>Decline</Button></div>}
      </div>
    )}
    </div>
  );
}

/* ---------- usage log entry ---------- */

export function UsageEntry({ entry: u }: { entry: UsageView }) {
  return (
    <Card>
      <p className="break-words text-body text-ink">
        {u.orgName} used your {u.category.toLowerCase()} data for {lowerFirst(u.purpose)}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="tabular text-lead font-medium text-accent">You earned {fmt(u.reward)} CSTY</span>
        <span className="text-small text-muted">{fmtDate(u.date)}</span>
      </div>
      {u.proofUrl && <div className="mt-3 flex min-h-11 items-center border-t border-line pt-3"><ProofLink href={u.proofUrl} /></div>}
    </Card>
  );
}

/** Icon in a soft round well, used at the start of rows and prompts. */
export function IconWell({ name, tone = "neutral" }: { name: Parameters<typeof Icon>[0]["name"]; tone?: "neutral" | "positive" | "accent" }) {
  const cls = tone === "positive" ? "bg-positive-soft text-positive" : tone === "accent" ? "bg-accent-soft text-accent" : "bg-tint text-ink-soft";
  return <span className={`grid size-11 shrink-0 place-items-center rounded-pill ${cls}`}><Icon name={name} /></span>;
}
