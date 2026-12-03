"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { connectCore, findWallet } from "@/lib/consentry/client/org";
import { friendlyError } from "@/lib/consentry/client/api";
import { CHAIN_ID_HEX } from "@/lib/consentry/shared";
import { Assurance, Button, Card, Icon, Screen, SkeletonCards, TxBanner } from "@/components/ui";

type CoreState = {
  /** Connected account, or null when not connected. */
  address: string | null;
  connecting: boolean;
  /** True until the first check for an already authorised account has finished. */
  checking: boolean;
  error?: string;
  connect: () => Promise<void>;
};

const CoreContext = createContext<CoreState | null>(null);

type Listener = (...args: unknown[]) => void;
type Injected = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, fn: Listener) => void;
  removeListener?: (event: string, fn: Listener) => void;
};
function describe(e: unknown): string {
  const code = (e as { code?: number | string })?.code;
  if (code === 4001) return "You cancelled the request in your wallet.";
  if (code === -32002) return "Core already has a request waiting. Open Core to continue.";
  return friendlyError(e);
}

/** Holds the Core wallet session for the organization and admin areas. */
export function CoreProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const busy = useRef(0);
  const current = useRef<string | null>(null);

  const run = useCallback(async (silent: boolean) => {
    busy.current += 1;
    setConnecting(true);
    if (!silent) setError(undefined);
    try {
      const res = await connectCore();
      current.current = res.address;
      setAddress(res.address);
      setError(undefined);
    } catch (e) {
      current.current = null;
      setAddress(null);
      if (!silent) setError(describe(e));
    } finally {
      busy.current -= 1;
      if (busy.current === 0) setConnecting(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    let cleanup = () => {};
    (async () => {
      const injected = (await findWallet()) as unknown as Injected | undefined;
      if (!alive) return;
      if (!injected) { setChecking(false); return; }

      // Keep the session across a page reload when Core has already authorised this site.
      try {
        const accounts = await injected.request({ method: "eth_accounts" });
        if (alive && Array.isArray(accounts) && accounts.length > 0) await run(true);
      } catch { /* not authorised yet: show the connect card */ }
      if (!alive) return;
      setChecking(false);

      const onAccounts: Listener = (accounts) => {
        if (busy.current > 0) return; // our own connect is already handling this
        if (Array.isArray(accounts) && accounts.length > 0) void run(true);
        else { current.current = null; setAddress(null); }
      };
      const onChain: Listener = (chainId) => {
        // Only react for a live session: never open Core for someone who has not connected.
        if (busy.current > 0 || !current.current) return;
        if (String(chainId).toLowerCase() === CHAIN_ID_HEX) { void run(true); return; }
        current.current = null;
        setAddress(null);
        setError("Core is on a different network. Connect again to switch back to Avalanche Fuji.");
      };
      injected.on?.("accountsChanged", onAccounts);
      injected.on?.("chainChanged", onChain);
      cleanup = () => {
        injected.removeListener?.("accountsChanged", onAccounts);
        injected.removeListener?.("chainChanged", onChain);
      };
    })();
    return () => { alive = false; cleanup(); };
  }, [run]);

  const connect = useCallback(() => run(false), [run]);
  const value = useMemo(() => ({ address, connecting, checking, error, connect }), [address, connecting, checking, error, connect]);
  return <CoreContext.Provider value={value}>{children}</CoreContext.Provider>;
}

export function useCore(): CoreState {
  const ctx = useContext(CoreContext);
  if (!ctx) throw new Error("useCore must be used inside <CoreProvider>");
  return ctx;
}

/** Renders its children once Core is connected; otherwise a connect card. */
export function ConnectGate({ title = "Connect to continue", subtitle, children }: { title?: string; subtitle?: string; children: React.ReactNode }) {
  const { address, connecting, checking, error, connect } = useCore();
  if (address) return <>{children}</>;
  return (
    <Screen glow back="/">
      {checking ? (
        <SkeletonCards count={1} />
      ) : (
        <div className="flex flex-1 flex-col justify-center pb-10">
          <Card className="flex flex-col items-center gap-4 text-center">
            <span className="grid size-12 place-items-center rounded-pill bg-tint text-ink-soft"><Icon name="wallet" /></span>
            <div>
              <h1 className="text-title font-medium text-ink text-balance">{title}</h1>
              <p className="mt-1.5 text-body text-muted text-balance">
                {subtitle ?? "Organizations and the Consentry admin use the Core wallet to confirm each action."}
              </p>
            </div>
            <Button full icon="wallet" loading={connecting} onClick={() => void connect()}>Connect Core wallet</Button>
            {error && (
              <div className="w-full text-left">
                <TxBanner state={{ status: "error", message: error }} />
              </div>
            )}
            <Assurance icon="shield">Consentry runs on the Avalanche Fuji test network. Core switches to it when you connect.</Assurance>
          </Card>
        </div>
      )}
    </Screen>
  );
}
