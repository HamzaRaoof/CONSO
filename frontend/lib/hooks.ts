"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { friendlyError } from "@/lib/consentry/client/api";

/** Load data on mount (and when deps change). `reload` refetches without flashing the skeleton. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const has = useRef(false);
  const reload = useCallback(async () => {
    setError(undefined);
    if (!has.current) setLoading(true); // a retry after a failed first load shows the skeleton, not an empty state
    // The public network endpoint occasionally refuses a burst of reads; retry quietly before showing an error.
    for (let attempt = 0; ; attempt++) {
      try { setData(await fnRef.current()); has.current = true; break; }
      catch (e) { if (attempt >= 2) { setError(friendlyError(e)); break; } await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); }
    }
    setLoading(false);
  }, []);
  /** Background refresh: keeps what is on screen if the call fails. */
  const poll = useCallback(async () => {
    try { setData(await fnRef.current()); has.current = true; setError(undefined); } catch { /* keep the last good data */ }
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setLoading(true); void reload(); }, deps);
  return { data, error, loading, reload, poll };
}

export type ActionState = { status: "idle" | "pending" | "success" | "error"; message?: string };

/**
 * Run a chain action with pending / success / failure states for <TxBanner />.
 * `run` resolves to the action's result, or undefined if it failed.
 */
export function useAction() {
  const [state, setState] = useState<ActionState>({ status: "idle" });
  const last = useRef<(() => Promise<unknown>) | null>(null);
  const run = useCallback(async <T,>(fn: () => Promise<T>, labels: { pending: string; success: string }): Promise<T | undefined> => {
    const attempt = async (): Promise<T | undefined> => {
      setState({ status: "pending", message: labels.pending });
      try { const r = await fn(); setState({ status: "success", message: labels.success }); return r; }
      catch (e) { setState({ status: "error", message: friendlyError(e) }); return undefined; }
    };
    last.current = attempt;
    return attempt();
  }, []);
  const retry = useCallback(() => { void last.current?.(); }, []);
  const reset = useCallback(() => setState({ status: "idle" }), []);
  return { state, run, retry, reset, pending: state.status === "pending" };
}

export const fmt = (n: string | number, digits = 2) =>
  Number(n).toLocaleString("en-GB", { maximumFractionDigits: digits });
export const fmtDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const daysLeft = (d: Date) => Math.max(0, Math.ceil((d.getTime() - Date.now()) / 86_400_000));
export const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
