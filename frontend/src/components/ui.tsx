// Small shared building blocks for the dot-matrix monochrome world.
import Link from "next/link";
import type { ReactNode } from "react";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function Widget({
  children, dark = false, className, as: Tag = "section", ...rest
}: { children: ReactNode; dark?: boolean; className?: string; as?: "section" | "div" | "article"; "aria-labelledby"?: string; "aria-label"?: string; "aria-live"?: "polite" | "off" }) {
  return (
    <Tag className={cx("rounded-[var(--radius-widget)] p-6", dark ? "bg-night text-white" : "bg-panel", className)} {...rest}>
      {children}
    </Tag>
  );
}

export function Label({ children, dark = false, className, id }: { children: ReactNode; dark?: boolean; className?: string; id?: string }) {
  return (
    <p id={id} className={cx("font-mono text-[11px] uppercase tracking-[0.12em]", dark ? "text-night-muted" : "text-muted", className)}>
      {children}
    </p>
  );
}

export function PageHeader({ title, sub, aside }: { title: string; sub?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.875rem] font-semibold leading-tight tracking-[-0.02em]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-[60ch] text-[0.9375rem] text-muted">{sub}</p>}
      </div>
      {aside}
    </header>
  );
}

export type Status = "inspect" | "watch" | "clear";

export function statusFor(probability: number, threshold: number): Status {
  if (probability >= threshold) return "inspect";
  if (probability >= 0.1) return "watch";
  return "clear";
}

const STATUS_STYLE: Record<Status, string> = {
  inspect: "bg-signal-soft text-signal",
  watch: "bg-watch-soft text-watch",
  clear: "bg-clear-soft text-clear",
};
const STATUS_TEXT: Record<Status, string> = { inspect: "Inspect", watch: "Watch", clear: "Clear" };

export function StatusPill({ status, children }: { status: Status; children?: ReactNode }) {
  return (
    <span className={cx("inline-flex h-6 items-center rounded-full px-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em]", STATUS_STYLE[status])}>
      {children ?? STATUS_TEXT[status]}
    </span>
  );
}

export function SimTag({ children = "Simulated data" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-dashed border-faint px-3 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
      {children}
    </span>
  );
}

export function ModelTag({ version }: { version?: string }) {
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-ink px-3 font-mono text-[11px] uppercase tracking-[0.1em] text-on-ink">
      <span aria-hidden className="size-1.5 rounded-full bg-on-ink" />
      Trained model{version ? ` · ${version}` : ""}
    </span>
  );
}

export function ButtonLink({ href, children, variant = "dark" }: { href: string; children: ReactNode; variant?: "dark" | "light" }) {
  return (
    <Link
      href={href}
      className={cx(
        "inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-medium transition-[background-color,transform] duration-150 active:scale-[0.98]",
        variant === "dark" ? "bg-ink text-on-ink hover:bg-ink-2" : "bg-panel text-ink hover:bg-hairline",
      )}
    >
      {children}
    </Link>
  );
}

export function Button({
  children, onClick, type = "button", variant = "dark", disabled, className, ...rest
}: {
  children: ReactNode; onClick?: () => void; type?: "button" | "submit"; variant?: "dark" | "light" | "ghost";
  disabled?: boolean; className?: string; "aria-pressed"?: boolean; "aria-label"?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
        variant === "dark" && "bg-ink text-on-ink hover:bg-ink-2",
        variant === "light" && "bg-ground text-ink hover:bg-hairline",
        variant === "ghost" && "text-ink hover:bg-ground",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-2xl bg-signal-soft px-4 py-3 text-sm text-signal">
      {children}
    </p>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("animate-pulse rounded-2xl bg-hairline", className)} />;
}

export function pct(p: number, digits = 1) {
  return `${(p * 100).toFixed(digits)}%`;
}

export function fmt(n: number, digits = 0) {
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
