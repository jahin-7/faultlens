"use client";

// The signature move: a ring of evenly spaced dots that pops in, then lights clockwise from
// 12 o'clock to the failure probability. Dots past the decision line light in signal red and
// the leading dot pulses.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { useCountUp } from "@/lib/useCountUp";

import { cx } from "./ui";

export function DotNumber({ value, className, suffix }: { value: string; className?: string; suffix?: string }) {
  // Doto renders "." as a plus-like glyph, so the decimal point is drawn as its own square dot.
  const [whole, frac] = value.split(".");
  return (
    <span className={cx("inline-flex items-baseline font-dot font-extrabold leading-none", className)}>
      <span>{whole}</span>
      {frac !== undefined && (
        <>
          <span aria-hidden className="mx-[0.06em] inline-block size-[0.14em] bg-current" />
          <span className="sr-only">.</span>
          <span>{frac}</span>
        </>
      )}
      {suffix && <span className="ml-[0.08em] font-mono text-[0.32em] font-medium">{suffix}</span>}
    </span>
  );
}

/** A dot-matrix number that counts up to its value. */
export function CountingNumber({ value, digits = 1, className, suffix }: { value: number; digits?: number; className?: string; suffix?: string }) {
  const shown = useCountUp(value);
  return <DotNumber value={shown.toFixed(digits)} className={className} suffix={suffix} />;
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

export function DotRing({
  value, threshold, size: requested = 280, dots = 40, label, dark = true,
}: { value: number; threshold: number; size?: number; dots?: number; label: string; dark?: boolean }) {
  const narrow = useNarrow();
  const size = narrow ? Math.min(requested, 232) : requested;
  const [lit, setLit] = useState(0);
  const target = Math.round(value * dots);
  const litRef = useRef(0);
  const mounted = useRef(false);

  useEffect(() => {
    // Step dot by dot from wherever the ring is now, so live updates glide instead of restarting.
    // The very first sweep waits for the pop-in to finish.
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const cur = litRef.current;
      if (cur === target) return;
      const next = reduce ? target : cur + (target > cur ? 1 : -1);
      litRef.current = next;
      setLit(next);
      timer = setTimeout(step, 22);
    };
    timer = setTimeout(step, mounted.current ? 0 : dots * 12 + 150);
    mounted.current = true;
    return () => clearTimeout(timer);
  }, [target, dots]);

  const dot = Math.max(6, Math.round(size / 26));
  const radius = size / 2 - dot;
  const thresholdIndex = Math.round(threshold * dots);
  const over = value >= threshold;
  const off = dark ? "bg-night-dot" : "bg-hairline";
  const on = dark ? "bg-white" : "bg-ink";
  // Round to whole pixels so server and client render identical style strings (no hydration mismatch).
  const at = (i: number) => {
    const angle = (i / dots) * 2 * Math.PI - Math.PI / 2;
    return { x: Math.round(size / 2 + radius * Math.cos(angle)), y: Math.round(size / 2 + radius * Math.sin(angle)) };
  };
  const t = at(thresholdIndex);

  return (
    <div role="img" aria-label={label} className="relative" style={{ width: size, height: size }}>
      {Array.from({ length: dots }, (_, i) => {
        const { x, y } = at(i);
        const isLit = i < lit;
        const red = isLit && over && i >= thresholdIndex;
        const leading = isLit && i === lit - 1 && lit === target && red;
        return (
          <span
            key={i}
            className="anim-pop absolute"
            style={{ left: x - dot / 2, top: y - dot / 2, width: dot, height: dot, ["--d" as string]: `${i * 12}ms` }}
          >
            <span
              className={cx(
                "block size-full rounded-full transition-[background-color,transform] duration-200",
                red ? "bg-signal" : isLit ? on : off,
                isLit && "scale-110",
                leading && "anim-pulse",
              )}
            />
          </span>
        );
      })}
      <span
        aria-hidden
        className={cx("anim-pop absolute rounded-full border", dark ? "border-night-muted" : "border-faint")}
        style={{ width: dot + 8, height: dot + 8, left: t.x - dot / 2 - 4, top: t.y - dot / 2 - 4, ["--d" as string]: `${dots * 12}ms` }}
      />
    </div>
  );
}
