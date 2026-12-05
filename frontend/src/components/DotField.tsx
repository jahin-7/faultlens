"use client";

import { useEffect, useRef } from "react";

import { cx } from "./ui";

/**
 * The dotted backdrop behind the landing hero and the auth panel. Dots near the cursor light up
 * in the accent and grow (a second, larger-dot layer masked to a circle at the pointer), and the
 * whole grid drifts a few pixels against the cursor. Positions are written to CSS variables in
 * one animation frame per move, so React never re-renders. Reduced motion keeps the spotlight
 * but drops the drift.
 */
export function DotField({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        const near = x > -120 && y > -120 && x < r.width + 120 && y < r.height + 120;
        el.style.setProperty("--mx", `${x}px`);
        el.style.setProperty("--my", `${y}px`);
        el.style.setProperty("--spot", near ? "1" : "0");
        if (!still) {
          el.style.setProperty("--px", `${((x / r.width - 0.5) * -16).toFixed(1)}px`);
          el.style.setProperty("--py", `${((y / r.height - 0.5) * -12).toFixed(1)}px`);
        }
      });
    };
    const leave = () => el.style.setProperty("--spot", "0");
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div ref={ref} aria-hidden className={cx("dot-field pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <div className="dot-base" />
      <div className="dot-spot" />
    </div>
  );
}
