"use client";
import { useState } from "react";
import { ConnectGate, CoreProvider, useCore } from "@/components/core";
import { Notice, OrgStatusBadge, type OrgStatusName } from "@/components/org";
import { Badge, Button, Card, EmptyState, ErrorState, Row, Screen, SkeletonCards, TxBanner } from "@/components/ui";
import { isAdmin, listOrgs, orgDetails, revokeOrg, verifyOrg, type OrgForm } from "@/lib/consentry/client/org";
import { fmt, fmtDate, shortAddr, useAction, useAsync } from "@/lib/hooks";

type OrgRow = { address: string; name: string; status: OrgStatusName; stake: string; registeredAt: Date; detailsHash: string };
type Details = { details: OrgForm; matchesChain: boolean };

const order: Record<OrgStatusName, number> = { Pending: 0, Verified: 1, Revoked: 2, None: 3 };

export default function AdminPage() {
  return (
    <CoreProvider>
      <ConnectGate title="Consentry admin" subtitle="Connect the Consentry admin account in Core to review organizations.">
        <Admin />
      </ConnectGate>
    </CoreProvider>
  );
}

function Admin() {
  const { address } = useCore();
  const s = useAsync(async () => {
    const admin = await isAdmin();
    const orgs: OrgRow[] = admin ? ((await listOrgs()) as OrgRow[]) : [];
    return { admin, orgs };
  }, [address]);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await s.reload(); setRefreshing(false); };

  const orgs = s.data
    ? s.data.orgs.filter((o) => o.status !== "None").sort((a, b) => order[a.status] - order[b.status] || b.registeredAt.getTime() - a.registeredAt.getTime())
    : [];
  const pending = orgs.filter((o) => o.status === "Pending").length;

  return (
    <Screen title="Organizations" back="/"
      subtitle={s.data?.admin && !s.loading ? (pending ? `${pending} waiting for review.` : "No registrations are waiting for review.") : undefined}
      action={s.data?.admin && !s.loading ? <Button variant="ghost" loading={refreshing} onClick={() => void refresh()}>Refresh</Button> : undefined}>
      {s.loading ? (
        <SkeletonCards />
      ) : !s.data ? (
        <ErrorState message={s.error ?? "Something went wrong"} onRetry={s.reload} />
      ) : !s.data.admin ? (
        <>
          <Notice>
            <p className="font-medium">This account is not the Consentry admin</p>
            <p className="mt-1">Connected account: {address ? shortAddr(address) : "none"}. Switch to the admin account in Core and this screen updates.</p>
          </Notice>
          <Button full variant="ghost" href="/">Back to welcome</Button>
        </>
      ) : orgs.length === 0 ? (
        <EmptyState icon="building" title="No organizations yet" body="Registrations appear here as soon as an organization submits its details."
          action={<Button variant="ghost" loading={refreshing} onClick={() => void refresh()}>Check again</Button>} />
      ) : (
        <div className="flex flex-col gap-3">
          {orgs.map((o) => <OrgCard key={o.address} org={o} reload={s.reload} />)}
        </div>
      )}
    </Screen>
  );
}

function OrgCard({ org, reload }: { org: OrgRow; reload: () => Promise<void> }) {
  const a = useAction();
  const [info, setInfo] = useState<Details | null>(null);
  const canVerify = org.status === "Pending";
  const canRevoke = org.status === "Pending" || org.status === "Verified";

  const view = async () => {
    const res = await a.run(async () => { const d = await orgDetails(org.address); setInfo(d); return d; },
      { pending: "Opening the submitted details… sign the request in your wallet", success: "Details loaded." });
    if (res) a.reset();
  };
  const verify = () => void a.run(async () => { const r = await verifyOrg(org.address); await reload(); return r; },
    { pending: "Verifying this organization… confirm in your wallet", success: `${org.name} is now verified.` });
  const revoke = () => void a.run(async () => { const r = await revokeOrg(org.address); await reload(); return r; },
    { pending: "Revoking this organization… confirm in your wallet", success: `${org.name} has been revoked and its stake forfeited.` });

  return (
    <Card as="article" className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-heading font-medium text-ink break-words">{org.name}</h2>
        <OrgStatusBadge status={org.status} />
      </div>

      <div>
        <Row label="Stake">{fmt(org.stake)} CSTY</Row>
        <Row label="Registered">{fmtDate(org.registeredAt)}</Row>
        <Row label="Account">{shortAddr(org.address)}</Row>
      </div>

      {info && (
        <div className="rise rounded-field border border-line bg-tint p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-small font-medium text-ink-soft">Submitted details</p>
            {info.matchesChain
              ? <Badge tone="positive" icon="check">Matches public record</Badge>
              : <Badge tone="accent" icon="alert">Does not match</Badge>}
          </div>
          <Row label="Companies House number">{info.details.companiesHouse || "Not provided"}</Row>
          <Row label="ICO number">{info.details.ico || "Not provided"}</Row>
          <Row label="Contact">
            {info.details.contactName || "Not provided"}
            {info.details.contactEmail && <><br />{info.details.contactEmail}</>}
          </Row>
          <Row label="Ethics reference">{info.details.ethicsRef || "Not provided"}</Row>
          <Row label="Data-use agreement">{info.details.acceptedAgreement ? "Accepted" : "Not accepted"}</Row>
        </div>
      )}

      <TxBanner state={a.state} onRetry={a.retry} onDismiss={a.reset} />

      {!info && <Button full variant="ghost" icon="eye" disabled={a.pending} onClick={() => void view()}>View details</Button>}

      {(canVerify || canRevoke) && (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            {canVerify && <div className="flex-1"><Button full disabled={a.pending} onClick={verify}>Verify</Button></div>}
            {canRevoke && <div className="flex-1"><Button full variant="danger" disabled={a.pending} onClick={revoke}>Revoke</Button></div>}
          </div>
          {canRevoke && <p className="text-small text-muted">Revoking removes this organization and forfeits its stake. This cannot be undone.</p>}
        </div>
      )}
    </Card>
  );
}
