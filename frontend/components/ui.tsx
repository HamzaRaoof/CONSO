"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ActionState } from "@/lib/hooks";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------- icons (1.5px stroke, 24px grid) ---------- */
const paths = {
  home: "M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z",
  data: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zm0 0v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6",
  inbox: "M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z",
  shield: "M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.300-1.200 7.500-4.5 7.500-9V6zM9 12l2 2 4-4",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-14v5l3 2",
  wallet: "M4 7a2 2 0 0 1 2-2h11v3M4 7v10a2 2 0 0 0 2 2h14V8H6a2 2 0 0 1-2-1zm12 6h1",
  plus: "M12 5v14M5 12h14",
  back: "M15 5l-7 7 7 7",
  chevron: "M9 5l7 7-7 7",
  check: "M5 12.500l4.5 4.500L19 7.500",
  alert: "M12 8v5m0 3h.01M10.300 3.900 2.600 17a2 2 0 0 0 1.700 3h15.400a2 2 0 0 0 1.700-3L13.700 3.900a2 2 0 0 0-3.400 0z",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z",
  building: "M5 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16M15 10h3a1 1 0 0 1 1 1v10M3 21h18M9 8h2M9 12h2M9 16h2",
  users: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.500 10a3.5 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.850M15.500 3.200a3.5 3.500 0 0 1 0 6.700",
  eye: "M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  external: "M14 5h5v5M19 5l-8 8M11 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-5",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6",
  spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.500M15.500 15.500 18 18M18 6l-2.5 2.500M8.500 15.500 6 18",
} as const;
export type IconName = keyof typeof paths;
export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={paths[name]} />
    </svg>
  );
}

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 font-medium tracking-[-0.02em]" style={{ fontSize: size * 0.82 }}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.35" />
        <path d="M17 7.500a7 7 0 1 0 0 9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="12" cy="12" r="2.200" fill="var(--color-accent)" />
      </svg>
      CONSENTRY
    </span>
  );
}

/* ---------- layout ---------- */

/** One screen. `back` shows a back button; `glow` adds the warm haze used on entry screens. */
export function Screen({ title, subtitle, back, action, glow, children, tabs }: {
  title?: string; subtitle?: string; back?: boolean | string; action?: React.ReactNode; glow?: boolean; children: React.ReactNode; tabs?: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <>
      {glow && <div className="glow pointer-events-none absolute inset-x-0 top-0 h-80" aria-hidden />}
      <header className="relative z-10 flex min-h-14 items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),12px)]">
        {back ? (
          <button type="button" aria-label="Back" onClick={() => (typeof back === "string" ? router.push(back) : router.back())}
            className="grid size-11 shrink-0 place-items-center rounded-pill bg-tint text-ink active:bg-line-soft">
            <Icon name="back" />
          </button>
        ) : <Logo />}
        <div className="ml-auto flex items-center gap-2">{action}</div>
      </header>
      <main className={cx("relative z-10 flex flex-1 flex-col gap-4 px-4 pt-4", tabs ? "pb-28" : "pb-10")}>
        {title && (
          <div className="mb-1">
            <h1 className="text-title font-medium text-ink text-balance">{title}</h1>
            {subtitle && <p className="mt-1.5 text-body text-muted">{subtitle}</p>}
          </div>
        )}
        {children}
      </main>
      {tabs}
    </>
  );
}

export type Tab = { href: string; label: string; icon: IconName };
/** Bottom navigation. A tab is active when the path starts with its href. */
export function TabBar({ tabs }: { tabs: Tab[] }) {
  const path = usePathname();
  const active = [...tabs].sort((a, b) => b.href.length - a.href.length).find((t) => path === t.href || path.startsWith(t.href + "/"))?.href;
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[430px] px-3 pb-[max(env(safe-area-inset-bottom),12px)]">
      <ul className="flex items-stretch justify-between rounded-pill border border-line-soft bg-raised/90 p-1 backdrop-blur-xl">
        {tabs.map((t) => {
          const on = t.href === active;
          return (
            <li key={t.href} className="min-w-0 flex-1">
              <Link href={t.href} aria-current={on ? "page" : undefined}
                className={cx("flex h-12 flex-col items-center justify-center gap-0.5 rounded-pill text-[11px] tracking-[-0.01em] whitespace-nowrap", on ? "bg-line-soft text-ink" : "text-muted")}>
                <Icon name={t.icon} size={18} />
                <span className="font-medium">{t.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ---------- surfaces ---------- */

export function Card({ children, className, as: As = "div" }: { children: React.ReactNode; className?: string; as?: "div" | "section" | "li" | "article" }) {
  return <As className={cx("rounded-card border border-line bg-surface p-5", className)}>{children}</As>;
}

/** A card that navigates. */
export function LinkCard({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return <Link href={href} className={cx("block rounded-card border border-line bg-surface p-5 active:bg-raised", className)}>{children}</Link>;
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mt-2 flex items-center justify-between">
      <h2 className="text-lead font-medium text-ink">{children}</h2>
      {action}
    </div>
  );
}

/** Label / value line inside a card. */
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-3 last:border-0 last:pb-0 first:pt-0">
      <span className="shrink-0 text-small text-muted">{label}</span>
      <span className="min-w-0 text-right text-small text-ink break-words">{children}</span>
    </div>
  );
}

export function Stat({ label, value, unit, big }: { label: string; value: React.ReactNode; unit?: string; big?: boolean }) {
  return (
    <div>
      <p className="text-small text-muted">{label}</p>
      <p className={cx("tabular mt-1 font-medium text-ink tracking-[-0.02em]", big ? "text-display" : "text-title")}>
        {value}{unit && <span className="ml-1.5 text-small font-normal tracking-normal text-muted">{unit}</span>}
      </p>
    </div>
  );
}

export type Tone = "neutral" | "accent" | "positive" | "warn";
export function Badge({ tone = "neutral", icon, children }: { tone?: Tone; icon?: IconName; children: React.ReactNode }) {
  const tones: Record<Tone, string> = {
    neutral: "bg-tint text-ink-soft", accent: "bg-accent-soft text-accent", positive: "bg-positive-soft text-positive", warn: "bg-warn-soft text-warn",
  };
  return (
    <span className={cx("inline-flex h-7 items-center gap-1 rounded-pill px-2.5 text-micro font-medium whitespace-nowrap", tones[tone])}>
      {icon && <Icon name={icon} size={13} />}{children}
    </span>
  );
}

/** "2 of 3 approved" with a bar. */
export function Progress({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = Math.min(100, max ? (value / max) * 100 : 0);
  return (
    <div>
      {label && <p className="mb-2 text-small text-muted">{label}</p>}
      <div className="h-1.5 overflow-hidden rounded-pill bg-tint" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
        <div className={cx("h-full rounded-pill", pct >= 100 ? "bg-positive" : "bg-accent")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/* ---------- controls ---------- */

type ButtonProps = {
  variant?: "primary" | "ghost" | "danger"; size?: "md" | "sm"; full?: boolean; loading?: boolean; icon?: IconName; href?: string;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className">;

/** primary = white pill (one per screen), ghost = secondary, danger = revoke / delete. */
export function Button({ variant = "primary", size = "md", full, loading, icon, href, children, disabled, ...rest }: ButtonProps) {
  const cls = cx(
    "inline-flex items-center justify-center gap-2 rounded-pill font-medium transition-opacity select-none",
    size === "md" ? "h-12 px-6 text-body" : "h-11 px-4 text-small",
    full && "w-full",
    variant === "primary" && "bg-ink text-bg active:opacity-80",
    variant === "ghost" && "border border-line-soft bg-tint text-ink active:bg-line-soft",
    variant === "danger" && "border border-accent/40 bg-accent-soft text-accent active:opacity-80",
    (disabled || loading) && "opacity-40 pointer-events-none",
  );
  const inner = (<>{loading ? <Spinner /> : icon ? <Icon name={icon} size={18} /> : null}{children}</>);
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  return <button type="button" className={cls} disabled={disabled || loading} {...rest}>{inner}</button>;
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg className="spinner" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.500" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.500" strokeLinecap="round" />
    </svg>
  );
}

const fieldCls = "h-13 w-full rounded-field border border-line bg-tint px-4 text-body text-ink placeholder:text-faint focus:border-ink-soft focus:outline-none";

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-small font-medium text-ink-soft">{label}</span>
      {children}
      {error ? <span className="mt-1.5 block text-small text-accent">{error}</span> : hint ? <span className="mt-1.5 block text-small text-muted">{hint}</span> : null}
    </label>
  );
}
export function Input(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, "className">) { return <input className={fieldCls} {...props} />; }
export function Textarea(props: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "className">) {
  return <textarea rows={3} className={cx(fieldCls, "h-auto py-3.5 leading-snug")} {...props} />;
}
export function Select({ children, ...props }: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "className">) {
  return <select className={cx(fieldCls, "appearance-none")} {...props}>{children}</select>;
}
export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex items-start gap-3 text-small text-ink-soft">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--color-ink)]" />
      <span>{children}</span>
    </label>
  );
}

/** Tappable option tiles (category pickers, age ranges). */
export function Choice<T extends string>({ options, value, onChange }: { options: { value: T; label: string; note?: string; disabled?: boolean }[]; value?: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-col gap-2" role="radiogroup">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} disabled={o.disabled} onClick={() => onChange(o.value)}
          className={cx("flex min-h-13 items-center justify-between rounded-field border px-4 text-left text-body",
            value === o.value ? "border-ink bg-tint text-ink" : "border-line bg-surface text-ink-soft", o.disabled && "opacity-45")}>
          <span>{o.label}</span>
          {o.note ? <span className="text-micro text-muted">{o.note}</span> : value === o.value ? <Icon name="check" size={18} /> : null}
        </button>
      ))}
    </div>
  );
}

/* ---------- states ---------- */

/** Pending / success / failure for any chain action. Renders nothing when idle. */
export function TxBanner({ state, onRetry, onDismiss }: { state: ActionState; onRetry?: () => void; onDismiss?: () => void }) {
  if (state.status === "idle") return null;
  const tone = state.status === "pending" ? "border-line-soft bg-tint text-ink-soft" : state.status === "success" ? "border-positive/30 bg-positive-soft text-positive" : "border-accent/40 bg-accent-soft text-accent";
  return (
    <div role="status" aria-live="polite" className={cx("rise flex items-start gap-3 rounded-card border p-4 text-small", tone)}>
      <span className="mt-0.5 shrink-0">{state.status === "pending" ? <Spinner /> : <Icon name={state.status === "success" ? "check" : "alert"} size={18} />}</span>
      <span className="min-w-0 flex-1 break-words">{state.message}</span>
      {state.status === "error" && onRetry && <button type="button" onClick={onRetry} className="-my-3 inline-flex min-h-11 shrink-0 items-center px-1 font-medium underline underline-offset-4">Try again</button>}
      {state.status === "success" && onDismiss && <button type="button" onClick={onDismiss} className="-my-3 inline-flex min-h-11 shrink-0 items-center px-1 font-medium">Done</button>}
    </div>
  );
}

export function EmptyState({ icon = "spark", title, body, action }: { icon?: IconName; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-line px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-pill bg-tint text-muted"><Icon name={icon} /></span>
      <p className="mt-4 text-lead font-medium text-ink">{title}</p>
      {body && <p className="mt-1.5 text-small text-muted text-balance">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <EmptyState icon="alert" title="We couldn't load this" body={message} action={onRetry && <Button variant="ghost" size="sm" onClick={onRetry}>Try again</Button>} />;
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-busy>
      {Array.from({ length: count }, (_, i) => <div key={i} className="skeleton h-28 rounded-card" />)}
    </div>
  );
}

/** A small reassurance line with a lock, e.g. "Encrypted on your device". */
export function Assurance({ children, icon = "lock" }: { children: React.ReactNode; icon?: IconName }) {
  return <p className="flex items-center gap-2 text-small text-muted"><Icon name={icon} size={16} className="shrink-0" />{children}</p>;
}

/** Link to a transaction on the explorer. */
export function ProofLink({ href, children = "View proof" }: { href?: string; children?: React.ReactNode }) {
  if (!href) return null;
  return <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 text-small font-medium text-ink underline underline-offset-4">{children}<Icon name="external" size={14} /></a>;
}
