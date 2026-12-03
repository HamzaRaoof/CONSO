"use client";
import { useState } from "react";
import { listPermissions, revokePermission } from "@/lib/consentry/client/contributor";
import { fmtDate, useAction, useAsync } from "@/lib/hooks";
import { Assurance, Button, Card, EmptyState, ErrorState, Row, Screen, SectionTitle, SkeletonCards, TxBanner } from "@/components/ui";
import { ContributorTabs, PermissionStatusBadge, QuietLink, type PermissionView } from "@/components/contributor";

export default function PermissionsPage() {
  const perms = useAsync<PermissionView[]>(listPermissions);
  const a = useAction();
  const [busyId, setBusyId] = useState<string | null>(null);

  const revoke = (requestId: string) => {
    setBusyId(requestId);
    void a.run(async () => { await revokePermission(requestId); await perms.reload(); },
      { pending: "Revoking your permission…", success: "Permission revoked. Your data will not be used for this request." });
  };

  const byNewest = (x: PermissionView, y: PermissionView) => y.grantedAt.getTime() - x.grantedAt.getTime();
  const all = perms.data ?? [];
  const active = all.filter((p) => p.status === "Active").sort(byNewest);
  const past = all.filter((p) => p.status !== "Active").sort(byNewest);

  const card = (p: PermissionView) => (
    <Card as="li" key={p.requestId} className={p.status === "Active" ? undefined : "opacity-80"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 break-words text-small font-medium text-ink-soft">{p.orgName}</span>
        <PermissionStatusBadge status={p.status} />
      </div>
      <p className="mt-2 break-words text-body font-medium text-ink">{p.purpose}</p>
      <div className="mt-4">
        <Row label="Granted">{fmtDate(p.grantedAt)}</Row>
        <Row label={p.expiresAt.getTime() < Date.now() ? "Expired" : "Expires"}>{fmtDate(p.expiresAt)}</Row>
      </div>
      {p.status === "Active" && (
        <div className="mt-4">
          <Button full variant="danger" loading={a.pending && busyId === p.requestId} disabled={a.pending} onClick={() => revoke(p.requestId)}>
            Revoke
          </Button>
        </div>
      )}
      <div className="mt-1 flex justify-center">
        <QuietLink href={`/contributor/requests/${p.requestId}`}>View request</QuietLink>
      </div>
    </Card>
  );

  return (
    <Screen title="My permissions" subtitle="Who may use your data, and for what." tabs={<ContributorTabs />}>
      <TxBanner state={a.state} onRetry={a.retry} onDismiss={a.reset} />

      {perms.loading ? (
        <SkeletonCards count={2} />
      ) : perms.error ? (
        <ErrorState message={perms.error} onRetry={perms.reload} />
      ) : all.length === 0 ? (
        <EmptyState icon="shield" title="No permissions yet"
          body="When you approve a request, the permission appears here. You can revoke it at any time."
          action={<Button href="/contributor/requests">See requests</Button>} />
      ) : (
        <>
          <SectionTitle>Active</SectionTitle>
          {active.length === 0 ? (
            <EmptyState icon="shield" title="No active permissions" body="Nobody may use your data right now."
              action={<Button variant="ghost" href="/contributor/requests">See requests</Button>} />
          ) : (
            <ul className="flex flex-col gap-3">{active.map(card)}</ul>
          )}

          {past.length > 0 && (
            <>
              <SectionTitle>Revoked and expired</SectionTitle>
              <ul className="flex flex-col gap-3">{past.map(card)}</ul>
            </>
          )}
        </>
      )}

      <Assurance>Revoking takes effect straight away. Your data is not used for that request afterwards.</Assurance>
    </Screen>
  );
}
