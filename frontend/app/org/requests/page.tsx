"use client";
import { useState } from "react";
import { ConnectGate, useCore } from "@/components/core";
import { AccountBadge, OrgTabs, RequestStatusBadge } from "@/components/org";
import { Button, EmptyState, ErrorState, Icon, LinkCard, Progress, Screen, SkeletonCards } from "@/components/ui";
import { myRequests } from "@/lib/consentry/client/org";
import { daysLeft, fmt, useAsync } from "@/lib/hooks";

export default function OrgRequestsPage() {
  return (
    <ConnectGate title="Your requests" subtitle="Connect your Core wallet to see the requests your organization has funded.">
      <Requests />
    </ConnectGate>
  );
}

function Requests() {
  const { address } = useCore();
  const s = useAsync(() => myRequests(), [address]);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await s.reload(); setRefreshing(false); };
  const list = s.data ? [...s.data].sort((a, b) => Number(b.id) - Number(a.id)) : undefined;

  return (
    <Screen title="My requests" subtitle="Approvals arrive as contributors give their permission." action={<AccountBadge address={address} />} tabs={<OrgTabs />}>
      {s.loading ? (
        <SkeletonCards />
      ) : !list ? (
        <ErrorState message={s.error ?? "Something went wrong"} onRetry={s.reload} />
      ) : list.length === 0 ? (
        <EmptyState icon="inbox" title="No requests yet" body="Create a request to ask contributors for permission to include their data in an aggregate result."
          action={<Button icon="plus" href="/org/requests/new">Create a request</Button>} />
      ) : (
        <>
          <div className="flex flex-col gap-3">
            {list.map((r) => (
              <LinkCard key={r.id} href={`/org/requests/${r.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 text-body font-medium text-ink break-words">{r.purpose}</p>
                  <RequestStatusBadge status={r.status} />
                </div>
                <div className="mt-4">
                  <Progress value={r.approvals} max={r.minGroup} label={`${r.approvals} of ${r.minGroup} approved`} />
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 text-small text-muted">
                  <span className="min-w-0 break-words">
                    {fmt(r.reward)} CSTY per contributor
                    {r.status === "Collecting" || r.status === "Ready" ? ` · ${daysLeft(r.expiresAt)} ${daysLeft(r.expiresAt) === 1 ? "day" : "days"} left` : ""}
                  </span>
                  <Icon name="chevron" size={16} className="shrink-0" />
                </div>
              </LinkCard>
            ))}
          </div>
          <Button full variant="ghost" loading={refreshing} onClick={() => void refresh()}>Refresh</Button>
        </>
      )}
    </Screen>
  );
}
