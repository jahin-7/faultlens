// Small shared building blocks for the clean-dashboard look: white cards, one blue accent, red only for risk.
import Link from "next/link";
import type { ReactNode } from "react";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function Widget({
  children, dark = false, className, as: Tag = "section", ...rest
}: { children: ReactNode; dark?: boolean; className?: string; as?: "section" | "div" | "article"; "aria-labelledby"?: string; "aria-label"?: string; "aria-live"?: "polite" | "off" }) {
  return (
    // `dark` once marked the black hero widget; heroes are now ordinary cards, so it only adds an accent border.
    <Tag className={cx("card rounded-[var(--radius-widget)] p-5 sm:p-6", dark && "border-accent/25", className)} {...rest}>
      {children}
    </Tag>
  );
}

export function Label({ children, className, id }: { children: ReactNode; dark?: boolean; className?: string; id?: string }) {
  return (
    // `dark` is still accepted from older call sites; labels look the same on every card now.
    <p id={id} className={cx("text-[13px] font-medium text-muted", className)}>
      {children}
    </p>
  );
}

export function PageHeader({ title, sub, aside }: { title: string; sub?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-balance text-[1.625rem] font-semibold leading-tight tracking-[-0.02em] sm:text-[1.875rem]">{title}</h1>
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
    <span className={cx("anim-pop inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-xs font-medium", STATUS_STYLE[status])}>
      <span aria-hidden className={cx("size-1.5 rounded-full bg-current", status === "inspect" && "anim-pulse")} />
      {children ?? STATUS_TEXT[status]}
    </span>
  );
}

export function ButtonLink({ href, children, variant = "dark" }: { href: string; children: ReactNode; variant?: "dark" | "light" }) {
  return (
    <Link
      href={href}
      className={cx(
        "inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-[background-color,transform,box-shadow] duration-150 active:scale-[0.97]",
        variant === "dark" ? "btn-sheen bg-accent text-on-accent shadow-sm hover:bg-accent-hover hover:shadow-md" : "border border-hairline bg-panel text-ink hover:bg-ground",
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
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-[background-color,color,transform,box-shadow] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
        variant === "dark" && "btn-sheen bg-accent text-on-accent shadow-sm hover:bg-accent-hover hover:shadow-md",
        variant === "light" && "border border-hairline bg-panel text-ink hover:bg-ground",
        variant === "ghost" && "text-ink hover:bg-ground",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/** A page with nothing in it yet: what would be here, and the way to fill it. */
export function EmptyState({ icon, title, children, actions }: { icon: ReactNode; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <Widget className="anim-rise flex flex-col items-center px-6 py-16 text-center">
      <span className="anim-pop grid size-12 place-items-center rounded-xl bg-accent-soft text-accent-ink" style={{ ["--d" as string]: "120ms" }}>{icon}</span>
      <h2 className="mt-5 text-lg font-semibold tracking-[-0.01em]">{title}</h2>
      <p className="mt-1.5 max-w-[42ch] text-sm text-muted">{children}</p>
      {actions && <div className="mt-6 flex flex-wrap justify-center gap-3">{actions}</div>}
    </Widget>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="anim-rise rounded-lg border border-signal/20 bg-signal-soft px-4 py-3 text-sm text-signal">
      {children}
    </p>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("skeleton rounded-[var(--radius-widget)]", className)} />;
}

export function pct(p: number, digits = 1) {
  return `${(p * 100).toFixed(digits)}%`;
}

export function fmt(n: number, digits = 0) {
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
