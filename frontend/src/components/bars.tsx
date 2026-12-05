import { cx } from "./ui";

/** Probability on a 0–100% track with the decision line marked; the fill grows in on mount. */
export function ProbabilityBar({ value, threshold, className, delay = 0 }: { value: number; threshold: number; className?: string; delay?: number }) {
  const over = value >= threshold;
  return (
    <div aria-hidden className={cx("relative h-2 rounded-full bg-hairline", className)}>
      <div
        className={cx("anim-grow-x spring-width h-full rounded-full", over ? "bg-signal" : "bg-accent")}
        style={{ width: `${Math.max(1, value * 100)}%`, ["--d" as string]: `${delay}ms` }}
      />
      <span className="anim-pop absolute -top-1 h-4 w-0.5 bg-accent" style={{ left: `${threshold * 100}%`, ["--d" as string]: `${delay + 500}ms` }} />
    </div>
  );
}

/** Where a reading sits within the band that holds 90% of dataset machines; the marker springs to its value. */
export function RangeBar({ value, min, max, p05, p95 }: { value: number; min: number; max: number; p05: number; p95: number }) {
  const pos = (x: number) => Math.max(0, Math.min(100, ((x - min) / (max - min)) * 100));
  return (
    <div aria-hidden className="relative h-2 rounded-full bg-hairline">
      <div className="anim-grow-x absolute inset-y-0 rounded-full bg-band" style={{ left: `${pos(p05)}%`, width: `${pos(p95) - pos(p05)}%` }} />
      <span
        className="spring-left absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-[3px] ring-panel"
        style={{ left: `${pos(value)}%` }}
      />
    </div>
  );
}

/** A draggable slider; the grey band behind it marks where 90% of dataset machines fall. */
export function RangeSlider({
  id, value, min, max, step, onChange, band, label, valueText, describedBy,
}: {
  id?: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void;
  band?: { p05: number; p95: number }; label?: string; valueText?: string; describedBy?: string;
}) {
  const pos = (x: number) => Math.max(0, Math.min(100, ((x - min) / (max - min)) * 100));
  const out = value < min || value > max;
  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-hairline">
        {band && (
          <div className="anim-grow-x absolute inset-y-0 rounded-full bg-band" style={{ left: `${pos(band.p05)}%`, width: `${pos(band.p95) - pos(band.p05)}%` }} />
        )}
        <div className="absolute inset-y-0 left-0 rounded-full bg-accent/25 transition-[width] duration-150" style={{ width: `${pos(value)}%` }} />
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.max(min, Math.min(max, value))}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        aria-label={label}
        aria-valuetext={valueText}
        aria-describedby={describedBy}
        className={cx("fl-slider relative", out && "is-out")}
      />
    </div>
  );
}

/** A row of rounded columns that grow up in sequence, scaled to their own range; the last `hot` columns light red. */
export function ColumnBars({ values, hot = 0, height = 96, dark = false }: { values: number[]; hot?: number; height?: number; dark?: boolean }) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  return (
    <div aria-hidden className="flex items-end gap-1.5" style={{ height }}>
      {values.map((v, i) => (
        <span
          key={i}
          className={cx("anim-grow-y flex-1 rounded-[5px]", i >= values.length - hot ? "bg-signal" : dark ? "bg-accent" : "bg-accent")}
          style={{ height: `${25 + ((v - lo) / span) * 75}%`, ["--d" as string]: `${i * 45}ms` }}
        />
      ))}
    </div>
  );
}
