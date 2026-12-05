import type { SweepPoint } from "@/lib/types";

import { cx } from "../ui";

/**
 * The model's probability across a slider's whole range (other readings held fixed).
 * Grey cells sit under the decision line; red cells are over it. Aligned with the slider above.
 */
export function RiskStrip({ points, threshold, min, max, value, stale }: {
  points: SweepPoint[] | undefined; threshold: number; min: number; max: number; value: number; stale?: boolean;
}) {
  const pos = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return (
    <div aria-hidden className={cx("relative mt-1.5 transition-opacity duration-200", stale && "opacity-50")}>
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full">
        {(points ?? Array.from({ length: 28 }, () => null)).map((p, i) => {
          const over = p && p.probability >= threshold;
          const strength = p ? Math.min(1, p.probability / threshold) : 0;
          return (
            <span
              key={i}
              className="anim-grow-y flex-1 rounded-[2px] transition-[background-color] duration-300"
              style={{
                ["--d" as string]: `${i * 18}ms`,
                background: !p
                  ? "var(--c-hairline)"
                  : over
                    ? `color-mix(in srgb, var(--c-signal) ${22 + Math.min(23, (p.probability - threshold) * 60)}%, transparent)`
                    : `color-mix(in srgb, var(--c-ink) ${6 + strength * 14}%, transparent)`,
              }}
            />
          );
        })}
      </div>
      <span className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-accent transition-[left] duration-150" style={{ left: `${pos}%` }} />
    </div>
  );
}
