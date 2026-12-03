"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ConnectGate, useCore } from "@/components/core";
import { OrgTabs, RequestStatusBadge } from "@/components/org";
import { Assurance, Button, Card, EmptyState, ErrorState, Progress, ProofLink, Row, Screen, SkeletonCards, TxBanner } from "@/components/ui";
import type { RequestView } from "@/lib/consentry/client/contributor";
import { cancelRequest, myRequests, runComputation } from "@/lib/consentry/client/org";
import { ADDR, EXPLORER_TX } from "@/lib/consentry/shared";
import { daysLeft, fmt, fmtDate, useAction, useAsync } from "@/lib/hooks";

type RunResult = { result: string; cohort: number; txHash: string };

/** The proof link is only returned when the computation runs, so keep it on this device for later visits. */
const PROOFS = "consentry.org.proofs";
const loadProof = (id: string): string | undefined => {
  try { return (JSON.parse(localStorage.getItem(PROOFS) ?? "{}") as Record<string, string>)[id]; } catch { return undefined; }
};
const saveProof = (id: string, txHash: string) => {
  try {
    const all = JSON.parse(localStorage.getItem(PROOFS) ?? "{}") as Record<string, string>;
    all[id] = txHash;
    localStorage.setItem(PROOFS, JSON.stringify(all));
  } catch { /* storage unavailable: the link is still shown for this visit */ }
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function OrgRequestPage() {
  return (
    <ConnectGate title="Request status" subtitle="Connect your Core wallet to see this request.">
      <RequestStatus />
    </ConnectGate>
  );
}

function RequestStatus() {
  const { id } = useParams<{ id: string }>();
  const { address } = useCore();
  const s = useAsync(() => myRequests(), [address]);
  const run = useAction();
  const cancel = useAction();
  const [ran, setRan] = useState<RunResult | null>(null);
  const [savedProof, setSavedProof] = useState<string | undefined>();
  const [refreshing, setRefreshing] = useState(false);

  const r: RequestView | undefined = s.data?.find((x) => x.id === id);
  const busy = run.pending || cancel.pending;
  const reload = s.reload;

  useEffect(() => { setSavedProof(loadProof(id)); }, [id]);

  // Approvals arrive from contributors' devices, so keep the count fresh while collecting.
  const collecting = r?.status === "Collecting";
  useEffect(() => {
    if (!collecting || busy) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void reload(); }, 12_000);
    return () => clearInterval(t);
  }, [collecting, busy, reload]);

  const refresh = async () => { setRefreshing(true); await reload(); setRefreshing(false); };

  const doRun = () => void run.run(async () => {
    const res = await runComputation(id);
    setRan(res);
    saveProof(id, res.txHash);
    setSavedProof(res.txHash);
    await reload();
    return res;
  }, { pending: "Running the approved computation… confirm in your wallet if asked. This can take up to 30 seconds", success: "Computation complete. Contributors have received their rewards." });

  const doCancel = () => void cancel.run(async () => { const res = await cancelRequest(id); await reload(); return res; },
    { pending: "Cancelling your request… confirm in your wallet", success: "Request cancelled. Locked funds were returned to your account." });

  return (
    <Screen title="Request status" back="/org/requests" tabs={<OrgTabs />}
      action={<Button variant="ghost" loading={refreshing} disabled={busy} onClick={() => void refresh()}>Refresh</Button>}>
      {s.loading ? (
        <SkeletonCards count={3} />
      ) : !s.data ? (
        <ErrorState message={s.error ?? "Something went wrong"} onRetry={reload} />
      ) : !r ? (
        <EmptyState icon="inbox" title="Request not found" body="This request does not belong to the connected account, or it does not exist."
          action={<Button variant="ghost" href="/org/requests">Back to my requests</Button>} />
      ) : (
        <Detail r={r} ran={ran} proof={ran?.txHash ?? savedProof} busy={busy} run={run} cancel={cancel} onRun={doRun} onCancel={doCancel} />
      )}
    </Screen>
  );
}

type Action = ReturnType<typeof useAction>;

function Detail({ r, ran, proof, busy, run, cancel, onRun, onCancel }: {
  r: RequestView; ran: RunResult | null; proof?: string; busy: boolean; run: Action; cancel: Action; onRun: () => void; onCancel: () => void;
}) {
  const completed = r.status === "Completed" || !!ran;
  const resultText = ran?.result ?? r.result;
  const included = ran?.cohort ?? r.approvals;
  const canRun = r.status === "Ready" || r.status === "Running";
  const offerRun = !completed && (r.status === "Collecting" || canRun);
  const missing = Math.max(0, r.minGroup - r.approvals);
  const canCancel = !completed && (r.status === "Collecting" || r.status === "Expired");

  return (
    <>
      <Card className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-small text-muted break-words">{r.category}</p>
          <RequestStatusBadge status={completed ? "Completed" : r.status} />
        </div>
        <p className="text-lead font-medium text-ink break-words">{r.purpose}</p>
        <Progress value={r.approvals} max={r.minGroup} label={`${r.approvals} of ${r.minGroup} approved`} />
      </Card>

      {completed && (
        <Card className="rise flex flex-col gap-4">
          <p className="text-small text-muted">Result</p>
          <p className="text-title font-medium text-ink text-balance break-words">{resultText ?? "The result has been recorded."}</p>
          <p className="tabular text-body text-ink-soft">{plural(included, "contributor")} included</p>
          <Assurance>Aggregate result only. No individual records leave the vault.</Assurance>
          {/* Without a saved link (another browser ran it), point at the contract's page on the public record. */}
          <ProofLink href={proof ? EXPLORER_TX + proof : `https://testnet.snowtrace.io/address/${ADDR.RequestEscrow}`} />
        </Card>
      )}

      <TxBanner state={run.state} onRetry={run.retry} onDismiss={run.reset} />

      {offerRun && (
        <div className="flex flex-col gap-2">
          <Button full loading={run.pending} disabled={!canRun || busy} onClick={onRun}>Run computation</Button>
          <p className="text-center text-small text-muted text-balance">
            {r.status === "Collecting" && `Available once ${plural(r.minGroup, "contributor")} have approved. ${missing} more needed.`}
            {r.status === "Ready" && "Enough contributors have approved. The result covers the whole group, never one person."}
            {r.status === "Running" && "A previous run was requested but did not finish. You can run it again."}
          </p>
        </div>
      )}

      {r.status === "Expired" && !completed && (
        <p className="text-small text-muted">This request expired before the computation was run. Cancel it to have the locked funds returned.</p>
      )}
      {r.status === "Cancelled" && (
        <p className="text-small text-muted">This request was cancelled and its locked funds were returned to your account.</p>
      )}

      <Card>
        <Row label="Data wanted">{r.fieldsWanted.join(", ") || "Not specified"}</Row>
        <Row label="Reward">{fmt(r.reward)} CSTY per contributor</Row>
        <Row label="Contributors wanted">{r.contributorsWanted}</Row>
        <Row label="Group minimum">{plural(r.minGroup, "contributor")}</Row>
        <Row label="Expires">
          {fmtDate(r.expiresAt)}
          {(r.status === "Collecting" || r.status === "Ready") && ` · ${plural(daysLeft(r.expiresAt), "day")} left`}
        </Row>
      </Card>

      <TxBanner state={cancel.state} onRetry={cancel.retry} onDismiss={cancel.reset} />

      {canCancel && (
        <div className="flex flex-col gap-2">
          <Button full variant="ghost" loading={cancel.pending} disabled={busy} onClick={onCancel}>Cancel request</Button>
          <p className="text-center text-small text-muted">Locked funds are returned to your account.</p>
        </div>
      )}
    </>
  );
}
