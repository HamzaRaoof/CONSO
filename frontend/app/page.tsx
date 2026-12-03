"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createVault, hasVault, parkVault } from "@/lib/consentry/client/contributor";
import { useAction } from "@/lib/hooks";
import { Assurance, Button, Screen, TxBanner } from "@/components/ui";

export default function WelcomePage() {
  const router = useRouter();
  const a = useAction();
  const [exists, setExists] = useState(false);

  // Read the device after mount so the first render matches the server.
  useEffect(() => { setExists(hasVault()); }, []);

  const create = () =>
    a.run(async () => { await createVault(); router.push("/contributor"); }, { pending: "Creating your vault…", success: "Your vault is ready." });

  return (
    <Screen glow>
      <div className="flex flex-1 flex-col">
        <div className="mt-8">
          <p className="text-small text-muted">A data bank for your health records</p>
          <h1 className="mt-3 text-display font-medium text-ink text-balance">
            Your health data, used only with your permission, rewarded every time.
          </h1>
          <p className="mt-4 text-body text-muted">
            Keep it in a private vault. Verified organizations ask before they use it, and you receive a reward each time they do.
          </p>
        </div>

        <div className="mt-8 flex flex-col gap-3">
          <Assurance icon="shield">No name, email or sign-up</Assurance>
          <Assurance icon="lock">Encrypted on your device</Assurance>
          <Assurance icon="check">You approve every use</Assurance>
        </div>

        <div className="mt-auto flex flex-col gap-3 pt-10">
          <TxBanner state={a.state} onRetry={a.retry} />
          {exists ? (
            <>
              <Button full onClick={() => router.push("/contributor")}>Open my vault</Button>
              {/* Demo only: lets one browser play several contributors. The current vault's key is kept on the device. */}
              <button type="button" onClick={() => { parkVault(); setExists(false); }}
                className="mx-auto inline-flex min-h-11 items-center text-small text-muted underline underline-offset-4">
                Start another vault (demo)
              </button>
            </>
          ) : (
            <Button full loading={a.pending} onClick={create}>Create anonymous vault</Button>
          )}
          <nav aria-label="Other roles" className="flex items-center justify-center gap-6">
            <Link href="/org" className="inline-flex min-h-11 items-center text-small text-muted underline underline-offset-4">I&apos;m an organization</Link>
            <Link href="/admin" className="inline-flex min-h-11 min-w-11 items-center justify-center text-small text-muted underline underline-offset-4">Admin</Link>
          </nav>
        </div>
      </div>
    </Screen>
  );
}
