"use client";

// The signature move: a risk gauge. The arc sweeps from zero to the failure probability, blue up to
// the decision line and red past it, so the colour changes at the exact moment the value crosses
// the line. A tick marks the line itself; the end knob pulses while the machine is over it.
import { useSyncExternalStore } from "react";

import { useCountUp } from "@/lib/useCountUp";

import { cx } from "./ui";

/** A number in the UI's tabular figures, with an optional small unit. */
export function Num({ value, className, suffix }: { value: string; className?: string; suffix?: string }) {
  return (
    <span className={cx("inline-flex items-baseline font-semibold leading-none tracking-[-0.03em] tabular-nums", className)}>
      {value}
      {suffix && <span className="ml-[0.1em] text-[0.42em] font-medium tracking-normal text-muted">{suffix}</span>}
    </span>
  );
}

/** A number that counts up to its value (`group` adds thousands commas); with `redAbove` it turns red the moment the count passes that line. */
export function CountingNumber({ value, digits = 1, className, suffix, redAbove, group = false }: { value: number; digits?: number; className?: string; suffix?: string; redAbove?: number; group?: boolean }) {
  const shown = useCountUp(value, redAbove === undefined ? 1100 : 1300);
  const red = redAbove !== undefined && shown >= redAbove;
  const text = group ? shown.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : shown.toFixed(digits);
  return <Num value={text} className={cx("transition-colors duration-200", red && "text-signal", className)} suffix={suffix} />;
}

const NARROW = "(max-width: 480px)";

/** True on phone-width screens; false during server render. */
function useNarrow() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(NARROW);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}

const SWEEP = 240; // degrees of arc, open at the bottom
const START = -SWEEP / 2;

function polar(c: number, r: number, deg: number) {
  const a = ((deg - 90) * Math.PI) / 180;
  // Two decimals so server and browser print identical attributes (no hydration mismatch).
  return { x: Math.round((c + r * Math.cos(a)) * 100) / 100, y: Math.round((c + r * Math.sin(a)) * 100) / 100 };
}

function arc(c: number, r: number, from: number, to: number) {
  if (to - from < 0.01) return "";
  const a = polar(c, r, START + from * SWEEP);
  const b = polar(c, r, START + to * SWEEP);
  const large = (to - from) * SWEEP > 180 ? 1 : 0;
  return `M ${a.x} ${a.y} A ${r} ${r} 0 ${large} 1 ${b.x} ${b.y}`;
}

export function RiskGauge({
  value, threshold, size: requested = 280, label,
}: { value: number; threshold: number; size?: number; label: string }) {
  const narrow = useNarrow();
  const size = narrow ? Math.min(requested, 232) : requested;
  // The arc follows a counted-up value, so it sweeps on mount and glides between live updates.
  const shown = Math.max(0, Math.min(1, useCountUp(value, 1300)));
  const stroke = Math.max(12, Math.round(size / 17));
  const c = size / 2;
  const r = c - stroke / 2 - 10;
  const over = shown >= threshold;
  const knob = polar(c, r, START + shown * SWEEP);
  const tickIn = polar(c, r - stroke / 2 - 4, START + threshold * SWEEP);
  const tickOut = polar(c, r + stroke / 2 + 7, START + threshold * SWEEP);
  const tickText = polar(c, r + stroke / 2 + 19, START + threshold * SWEEP);

  return (
    <div role="img" aria-label={label} className="anim-pop relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="overflow-visible">
        {Array.from({ length: 11 }, (_, i) => {
          const a = polar(c, r - stroke / 2 - 10, START + (i / 10) * SWEEP);
          const b = polar(c, r - stroke / 2 - (i % 5 === 0 ? 18 : 14), START + (i / 10) * SWEEP);
          return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--c-band)" strokeWidth={1.5} strokeLinecap="round" />;
        })}
        <path d={arc(c, r, 0, 1)} fill="none" stroke="var(--c-hairline)" strokeWidth={stroke} strokeLinecap="round" />
        {/* the over-the-line zone, faintly, so the danger area is visible before the value reaches it */}
        <path d={arc(c, r, threshold, 1)} fill="none" stroke="var(--c-signal-soft)" strokeWidth={stroke} strokeLinecap="round" />
        <path d={arc(c, r, 0, Math.min(shown, threshold))} fill="none" stroke="var(--c-accent)" strokeWidth={stroke} strokeLinecap="round" />
        {over && <path d={arc(c, r, threshold, shown)} fill="none" stroke="var(--c-signal)" strokeWidth={stroke} strokeLinecap="round" />}
        <line x1={tickIn.x} y1={tickIn.y} x2={tickOut.x} y2={tickOut.y} stroke="var(--c-ink)" strokeWidth={2.5} strokeLinecap="round" />
        <text x={tickText.x} y={tickText.y} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight={600} fill="var(--c-muted)">
          {(threshold * 100).toFixed(0)}%
        </text>
        <circle cx={knob.x} cy={knob.y} r={stroke / 2 + 3} fill="var(--c-panel)" stroke={over ? "var(--c-signal)" : "var(--c-accent)"} strokeWidth={3}
          style={{ filter: "drop-shadow(0 2px 4px rgb(15 23 42 / 0.25))", transition: "stroke 200ms" }} />
      </svg>
      {over && Math.abs(shown - value) < 0.001 && (
        <span aria-hidden className="anim-pulse pointer-events-none absolute rounded-full"
          style={{ width: stroke + 6, height: stroke + 6, left: knob.x - stroke / 2 - 3, top: knob.y - stroke / 2 - 3 }} />
      )}
    </div>
  );
}
