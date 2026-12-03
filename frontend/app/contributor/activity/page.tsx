"use client";
import { usageLog } from "@/lib/consentry/client/contributor";
import { useState } from "react";
import { useAsync } from "@/lib/hooks";
import { Assurance, Button, EmptyState, ErrorState, Screen, SkeletonCards } from "@/components/ui";
import { ContributorTabs, RefreshButton, UsageEntry, type UsageView } from "@/components/contributor";

export default function ActivityPage() {
  const log = useAsync<UsageView[]>(usageLog);
  const entries = log.data ?? [];
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await log.reload(); setRefreshing(false); };

  return (
    <Screen title="Activity" subtitle="Every time your data was used, by whom, and why." tabs={<ContributorTabs />}
      action={<RefreshButton onRefresh={refresh} busy={refreshing} />}>
      {log.loading ? (
        <SkeletonCards count={3} />
      ) : log.error ? (
        <ErrorState message={log.error} onRetry={log.reload} />
      ) : entries.length === 0 ? (
        <EmptyState icon="clock" title="No activity yet"
          body="Rewards appear here when an organization uses data you permitted."
          action={<Button href="/contributor/requests">See requests</Button>} />
      ) : (
        <>
          {/* Timeline: a rail down the left with one marker per use. */}
          <ol className="ml-1.5 flex flex-col gap-3 border-l border-line pl-5">
            {entries.map((u) => (
              <li key={`${u.requestId}-${u.date.getTime()}`} className="relative">
                <span className="absolute top-7 -left-[25px] size-2.5 rounded-pill bg-accent ring-4 ring-bg" aria-hidden />
                <UsageEntry entry={u} />
              </li>
            ))}
          </ol>
          {entries.some((u) => u.proofUrl) && <Assurance icon="shield">Each entry links to its proof on the public record.</Assurance>}
        </>
      )}
    </Screen>
  );
}
