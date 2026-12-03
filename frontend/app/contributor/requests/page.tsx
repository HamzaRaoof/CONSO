"use client";
import { useState } from "react";
import { listRequests } from "@/lib/consentry/client/contributor";
import { useAsync } from "@/lib/hooks";
import { Button, EmptyState, ErrorState, Screen, SectionTitle, SkeletonCards } from "@/components/ui";
import { ContributorTabs, RefreshButton, RequestCard, isOpen } from "@/components/contributor";

export default function RequestsPage() {
  const reqs = useAsync(listRequests);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => { setRefreshing(true); await reqs.reload(); setRefreshing(false); };

  const all = reqs.data ?? [];
  // Newest first within each group.
  const open = all.filter(isOpen).sort((x, y) => Number(y.id) - Number(x.id));
  const past = all.filter((r) => !isOpen(r)).sort((x, y) => Number(y.id) - Number(x.id));

  return (
    <Screen title="Requests" subtitle="Organizations asking for your permission." tabs={<ContributorTabs />}
      action={<RefreshButton onRefresh={refresh} busy={refreshing} />}>
      {reqs.loading ? (
        <SkeletonCards count={2} />
      ) : reqs.error ? (
        <ErrorState message={reqs.error} onRetry={reqs.reload} />
      ) : all.length === 0 ? (
        <EmptyState icon="inbox" title="No requests yet"
          body="When a verified organization asks to use your data, the request appears here. Make sure your vault holds data so you are ready."
          action={<Button variant="ghost" href="/contributor/data">View my data</Button>} />
      ) : (
        <>
          <SectionTitle>Open</SectionTitle>
          {open.length === 0 ? (
            <EmptyState icon="inbox" title="No open requests"
              body="There is nothing waiting for your decision. New requests appear here."
              action={<Button variant="ghost" href="/contributor/permissions">View my permissions</Button>} />
          ) : (
            <div className="flex flex-col gap-3">
              {open.map((r) => <RequestCard key={r.id} request={r} />)}
            </div>
          )}

          {past.length > 0 && (
            <>
              <SectionTitle>Past</SectionTitle>
              <div className="flex flex-col gap-3">
                {past.map((r) => <RequestCard key={r.id} request={r} quiet />)}
              </div>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
