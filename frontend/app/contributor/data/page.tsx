"use client";
import { useState } from "react";
import { deleteData, listData } from "@/lib/consentry/client/contributor";
import { fmtDate, useAction, useAsync } from "@/lib/hooks";
import { Assurance, Button, Card, EmptyState, ErrorState, Screen, SkeletonCards, TxBanner } from "@/components/ui";
import { ContributorTabs, IconWell, type DataItem } from "@/components/contributor";

export default function MyDataPage() {
  const data = useAsync<DataItem[]>(listData);
  const a = useAction();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const remove = (id: string) => {
    setConfirmId(null);
    setBusyId(id);
    void a.run(async () => { await deleteData(id); await data.reload(); },
      { pending: "Deleting your data…", success: "Deleted. The encrypted copy is gone and its key is destroyed." });
  };

  const items = data.data ?? [];

  return (
    <Screen title="My data" subtitle="Everything held in your vault." tabs={<ContributorTabs />}>
      <TxBanner state={a.state} onRetry={a.retry} onDismiss={a.reset} />

      {data.loading ? (
        <SkeletonCards count={2} />
      ) : data.error ? (
        <ErrorState message={data.error} onRetry={data.reload} />
      ) : items.length === 0 ? (
        <EmptyState icon="data" title="Your vault is empty"
          body="Add your eye health readings so organizations can ask for your permission to use them."
          action={<Button href="/contributor/add" icon="plus">Add data</Button>} />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {items.map((d) => (
              <Card as="li" key={d.id}>
                <div className="flex items-center gap-3">
                  <IconWell name="eye" />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-body font-medium text-ink">{d.category}</p>
                    <p className="text-small text-muted">Added {fmtDate(d.addedAt)}</p>
                  </div>
                </div>
                <div className="mt-4">
                  {confirmId === d.id ? (
                    <div className="rise">
                      <p className="mb-3 text-small text-muted">This cannot be undone. Any permission that relies on this data will stop working.</p>
                      <div className="flex flex-col gap-2">
                        <Button full variant="danger" icon="trash" disabled={a.pending} onClick={() => remove(d.id)}>Delete permanently</Button>
                        <Button full variant="ghost" onClick={() => setConfirmId(null)}>Keep it</Button>
                      </div>
                    </div>
                  ) : (
                    <Button full variant="danger" icon="trash" loading={a.pending && busyId === d.id} disabled={a.pending} onClick={() => setConfirmId(d.id)}>
                      Delete
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </ul>
          <Button full href="/contributor/add" icon="plus">Add data</Button>
        </>
      )}

      <Assurance>Deleting removes the encrypted copy and destroys its key, so it can never be read again.</Assurance>
    </Screen>
  );
}
