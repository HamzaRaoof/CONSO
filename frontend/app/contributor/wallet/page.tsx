"use client";
import { useEffect, useState } from "react";
import { summary, usageLog, vaultAddress } from "@/lib/consentry/client/contributor";
import { fmt, fmtDate, shortAddr, useAsync } from "@/lib/hooks";
import { Button, Card, EmptyState, ErrorState, ProofLink, Screen, SectionTitle, SkeletonCards, Stat } from "@/components/ui";
import { ContributorTabs, RefreshButton, type UsageView } from "@/components/contributor";

export default function EarningsPage() {
  const sum = useAsync(summary);
  const log = useAsync<UsageView[]>(usageLog);
  const [vaultId, setVaultId] = useState<string | null>(null);

  // Read the device after mount so the first render matches the server.
  useEffect(() => {
    try { setVaultId(shortAddr(vaultAddress())); } catch { setVaultId(null); }
  }, []);

  const history = log.data ?? [];
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await Promise.all([sum.reload(), log.reload()]); setRefreshing(false); };

  return (
    <Screen back="/contributor" title="Earnings" tabs={<ContributorTabs />} action={<RefreshButton onRefresh={refresh} busy={refreshing} />}>
      {sum.loading ? (
        <div className="skeleton h-48 rounded-card" aria-busy />
      ) : sum.error || !sum.data ? (
        <ErrorState message={sum.error ?? "Your balance is not available right now."} onRetry={sum.reload} />
      ) : (
        <Card>
          <Stat big label="Balance" value={fmt(sum.data.balance)} unit="CSTY" />
          <div className="mt-5 border-t border-line pt-5">
            <Stat label="Total earned" value={fmt(sum.data.totalEarned)} unit="CSTY" />
          </div>
        </Card>
      )}

      <SectionTitle>Reward history</SectionTitle>
      {log.loading ? (
        <SkeletonCards count={2} />
      ) : log.error ? (
        <ErrorState message={log.error} onRetry={log.reload} />
      ) : history.length === 0 ? (
        <EmptyState icon="wallet" title="No rewards yet"
          body="You receive a reward each time an organization uses data you permitted."
          action={<Button href="/contributor/requests">See requests</Button>} />
      ) : (
        <Card>
          <ul>
            {history.map((u) => (
              <li key={`${u.requestId}-${u.date.getTime()}`} className="border-b border-line py-4 first:pt-0 last:border-0 last:pb-0">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="break-words text-body text-ink">{u.orgName}</p>
                    <p className="text-small text-muted">{fmtDate(u.date)}</p>
                  </div>
                  <span className="tabular shrink-0 text-body font-medium text-accent">+{fmt(u.reward)} CSTY</span>
                </div>
                {u.proofUrl && <div className="mt-1 flex min-h-11 items-center"><ProofLink href={u.proofUrl} /></div>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {vaultId && (
        <p className="mt-2 text-center text-micro text-faint">
          Vault ID <span className="tabular text-muted">{vaultId}</span>
        </p>
      )}
    </Screen>
  );
}
