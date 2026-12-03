"use client";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { approveRequest, listData, listRequests, revokePermission } from "@/lib/consentry/client/contributor";
import { fmt, fmtDate, useAction, useAsync } from "@/lib/hooks";
import { Assurance, Badge, Button, Card, EmptyState, ErrorState, Progress, Row, Screen, SkeletonCards, TxBanner } from "@/components/ui";
import {
  IconWell, MyPermissionBadge, QuietLink, RefreshButton, RequestStatusBadge, approvalCap, daysLeftLabel, isOpen, markDeclined, type DataItem,
} from "@/components/contributor";

const closedNote: Record<string, string> = {
  Running: "The combined calculation is in progress, so new approvals are closed.",
  Completed: "This request is complete.",
  Cancelled: "The organization cancelled this request. Nothing was used.",
  Expired: "This request has expired. Nothing more will be used.",
};

export default function RequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const reqs = useAsync(listRequests);
  const data = useAsync<DataItem[]>(listData);
  const a = useAction();
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => { setRefreshing(true); await Promise.all([reqs.reload(), data.reload()]); setRefreshing(false); };

  const r = reqs.data?.find((x) => x.id === id);

  const goBack = () => {
    if (window.history.length > 1) router.back();
    else router.push("/contributor/requests");
  };

  // Declining records nothing publicly: it is remembered on this device, and approving stays possible here.
  const decline = () => { markDeclined(id); goBack(); };

  const approve = () =>
    void a.run(async () => { await approveRequest(id); await reqs.reload(); },
      { pending: "Securing your permission…", success: "Permission recorded. You'll be rewarded when your data is used." });

  const revoke = () =>
    void a.run(async () => { await revokePermission(id); await reqs.reload(); },
      { pending: "Revoking your permission…", success: "Permission revoked. Your data will not be used for this request." });

  if (reqs.loading) {
    return <Screen back><SkeletonCards count={3} /></Screen>;
  }
  if (reqs.error) {
    return <Screen back><ErrorState message={reqs.error} onRetry={reqs.reload} /></Screen>;
  }
  if (!r) {
    return (
      <Screen back>
        <EmptyState icon="inbox" title="Request not found" body="It may have been removed. You can see every request in the list."
          action={<Button variant="ghost" href="/contributor/requests">Back to requests</Button>} />
      </Screen>
    );
  }

  const open = isOpen(r);
  const active = r.myPermission === "Active";
  const full = r.approvals >= r.contributorsWanted;
  const hasData = (data.data ?? []).some((d) => d.categoryId === r.categoryId);
  const needsData = !data.loading && !data.error && !hasData;
  const category = r.category.toLowerCase();
  const cap = approvalCap(r);

  return (
    <Screen back action={<RefreshButton onRefresh={refresh} busy={refreshing} />}>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 break-words text-body font-medium text-ink-soft">{r.orgName}</span>
          {r.verified ? <Badge tone="positive" icon="check">Verified</Badge> : <Badge tone="warn">Not verified</Badge>}
        </div>
        <h1 className="mt-3 break-words text-title font-medium text-ink text-balance">{r.purpose}</h1>
      </div>

      {r.status === "Completed" && (
        <Card>
          <p className="text-small text-muted">Combined result</p>
          <p className="mt-1 break-words text-lead font-medium text-ink">{r.result ?? "The combined result was delivered to the organization."}</p>
          {active && (
            <div className="mt-4 border-t border-line pt-4">
              <p className="tabular text-lead font-medium text-accent">+{fmt(r.reward)} CSTY</p>
              <p className="mt-1 text-small text-muted">Your reward was paid to your vault.</p>
              <QuietLink href="/contributor/activity">See it in your activity</QuietLink>
            </div>
          )}
        </Card>
      )}

      <Card>
        <p className="text-small font-medium text-ink-soft">What you allow</p>
        <p className="mt-2 break-words text-body text-ink">
          You allow {r.orgName} to include your {category} data in one combined calculation for this purpose. They receive a combined result only, never your individual readings.
        </p>
        <p className="mt-3 break-words text-small text-muted">
          Data used: {r.fieldsWanted.length ? r.fieldsWanted.join(", ") : category} · Reward: <span className="tabular font-medium text-accent">{fmt(r.reward)} CSTY</span>
        </p>
      </Card>

      {/* The decision sits directly under the permission text so it is on screen without scrolling. */}
      <TxBanner state={a.state} onRetry={a.retry} onDismiss={a.reset} />

      {active ? (
        <Card>
          <div className="flex items-start gap-3">
            <IconWell name="check" tone="positive" />
            <div className="min-w-0">
              <p className="text-body font-medium text-ink">You approved this request</p>
              <p className="mt-1 text-small text-muted">
                {r.status === "Completed"
                  ? "Your data was included in the combined result."
                  : "You'll be rewarded when your data is used. You can revoke your permission at any time."}
              </p>
            </div>
          </div>
          <div className="mt-5">
            <Button full variant="danger" loading={a.pending} onClick={revoke}>Revoke permission</Button>
          </div>
        </Card>
      ) : open ? (
        <div className="flex flex-col gap-3">
          {r.myPermission === "Revoked" && (
            <div className="flex flex-wrap items-center gap-2">
              <MyPermissionBadge permission={r.myPermission} />
              <span className="text-small text-muted">You can approve again while the request is open.</span>
            </div>
          )}

          {full ? (
            <Card>
              <p className="text-body text-ink">This request already has all the contributors it needs.</p>
              <p className="mt-1 text-small text-muted">Nothing is needed from you. Your data has not been used.</p>
            </Card>
          ) : needsData ? (
            <>
              <Card>
                <div className="flex items-start gap-3">
                  <IconWell name="plus" />
                  <div className="min-w-0">
                    <p className="text-body font-medium text-ink">Add your {category} data first</p>
                    <p className="mt-1 text-small text-muted">You can approve this request once your vault holds data in this category.</p>
                  </div>
                </div>
                <div className="mt-5">
                  <Button full href="/contributor/add" icon="plus">Add data</Button>
                </div>
              </Card>
              <Button full variant="ghost" onClick={decline}>Decline</Button>
            </>
          ) : (
            <>
              <Button full loading={a.pending || data.loading} onClick={approve}>
                {r.myPermission === "Revoked" ? "Approve again" : "Approve"}
              </Button>
              <Button full variant="ghost" disabled={a.pending} onClick={decline}>Decline</Button>
              <Assurance>You can revoke this permission at any time.</Assurance>
            </>
          )}
        </div>
      ) : (
        <Card>
          <div className="flex flex-wrap items-center gap-2">
            <RequestStatusBadge status={r.status} />
            <MyPermissionBadge permission={r.myPermission} />
          </div>
          <p className="mt-3 text-small text-muted">{closedNote[r.status] ?? "This request is closed."}</p>
        </Card>
      )}

      <Card>
        <Row label="Data used">
          {r.fieldsWanted.length ? r.fieldsWanted.map((f) => <span key={f} className="block">{f}</span>) : r.category}
        </Row>
        <Row label="Reward"><span className="tabular font-medium text-accent">{fmt(r.reward)} CSTY</span></Row>
        <Row label="Group rule">Only used in groups of {r.minGroup} or more</Row>
        <Row label="Progress">{r.approvals} of {cap} approved</Row>
        <Row label="Expires on">{fmtDate(r.expiresAt)}{open ? ` · ${daysLeftLabel(r.expiresAt).toLowerCase()}` : ""}</Row>
        <Row label="Status"><RequestStatusBadge status={r.status} /></Row>
        <div className="mt-4">
          <Progress value={r.approvals} max={cap} />
        </div>
      </Card>
    </Screen>
  );
}
