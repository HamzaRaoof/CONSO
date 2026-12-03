"use client";
import { useEffect, useState } from "react";
import { listData, listRequests, summary, usageLog } from "@/lib/consentry/client/contributor";
import { fmt, useAsync } from "@/lib/hooks";
import { Button, Card, EmptyState, ErrorState, Icon, LinkCard, Screen, SectionTitle, SkeletonCards, Stat } from "@/components/ui";
import { ContributorTabs, IconWell, QuietLink, RefreshButton, RequestCard, UsageEntry, declinedIds, isOpen, type DataItem, type UsageView } from "@/components/contributor";

export default function ContributorHomePage() {
  const sum = useAsync(summary);
  const data = useAsync<DataItem[]>(listData);
  const reqs = useAsync(listRequests);
  const log = useAsync<UsageView[]>(usageLog);

  const [refreshing, setRefreshing] = useState(false);
  const [, setDeclinedTick] = useState(0);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([sum.reload(), data.reload(), reqs.reload(), log.reload()]);
    setRefreshing(false);
  };

  // Rewards and new requests arrive from other people's actions, so keep this screen fresh while it is open.
  const { poll: pollSum } = sum, { poll: pollReqs } = reqs, { poll: pollLog } = log;
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") { void pollSum(); void pollReqs(); void pollLog(); }
    }, 20_000);
    return () => clearInterval(t);
  }, [pollSum, pollReqs, pollLog]);

  const noData = !data.loading && !data.error && (data.data?.length ?? 0) === 0;
  const declined = declinedIds();
  const fresh = (reqs.data ?? []).filter((r) => r.myPermission === "None" && isOpen(r) && !declined.includes(r.id)).slice(0, 2);
  const recent = (log.data ?? []).slice(0, 3);

  return (
    <Screen title="Your vault" tabs={<ContributorTabs />} action={<RefreshButton onRefresh={refresh} busy={refreshing} />}>
      {noData && (
        <Card className="rise">
          <div className="flex items-start gap-3">
            <IconWell name="plus" />
            <div className="min-w-0">
              <p className="text-lead font-medium text-ink">Add your first data</p>
              <p className="mt-1 text-small text-muted">
                Organizations can only ask for your permission once your vault holds data. It takes about a minute.
              </p>
            </div>
          </div>
          <div className="mt-5">
            <Button full href="/contributor/add" icon="plus">Add data</Button>
          </div>
        </Card>
      )}

      {sum.loading ? (
        <div className="skeleton h-48 rounded-card" aria-busy />
      ) : sum.error || !sum.data ? (
        <ErrorState message={sum.error ?? "Your balance is not available right now."} onRetry={sum.reload} />
      ) : (
        <Card>
          <Stat big label="Balance" value={fmt(sum.data.balance)} unit="CSTY" />
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-5">
            <Stat label="Total earned" value={fmt(sum.data.totalEarned)} unit="CSTY" />
            <Stat label="Active permissions" value={sum.data.activePermissions} />
          </div>
        </Card>
      )}

      <LinkCard href="/contributor/wallet">
        <div className="flex items-center gap-3">
          <IconWell name="wallet" />
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium text-ink">Earnings</p>
            <p className="text-small text-muted">Balance and reward history</p>
          </div>
          <Icon name="chevron" className="shrink-0 text-muted" />
        </div>
      </LinkCard>

      <SectionTitle action={<QuietLink href="/contributor/requests">See all</QuietLink>}>New requests</SectionTitle>
      {reqs.loading ? (
        <SkeletonCards count={1} />
      ) : reqs.error ? (
        <ErrorState message={reqs.error} onRetry={reqs.reload} />
      ) : fresh.length === 0 ? (
        <EmptyState icon="inbox" title="No new requests"
          body="When a verified organization asks to use your data, the request appears here for you to approve or decline."
          action={noData
            ? <Button variant="ghost" href="/contributor/add">Add data to be ready</Button>
            : <Button variant="ghost" href="/contributor/requests">View all requests</Button>} />
      ) : (
        <div className="flex flex-col gap-3">
          {fresh.map((r) => <RequestCard key={r.id} request={r} onDecline={() => setDeclinedTick((n) => n + 1)} />)}
        </div>
      )}

      <SectionTitle action={<QuietLink href="/contributor/activity">See all</QuietLink>}>Recent activity</SectionTitle>
      {log.loading ? (
        <SkeletonCards count={1} />
      ) : log.error ? (
        <ErrorState message={log.error} onRetry={log.reload} />
      ) : recent.length === 0 ? (
        <EmptyState icon="clock" title="No activity yet"
          body="Rewards appear here when an organization uses data you permitted."
          action={<Button variant="ghost" href="/contributor/permissions">View my permissions</Button>} />
      ) : (
        <div className="flex flex-col gap-3">
          {recent.map((u) => <UsageEntry key={`${u.requestId}-${u.date.getTime()}`} entry={u} />)}
        </div>
      )}
    </Screen>
  );
}
