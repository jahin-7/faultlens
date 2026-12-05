"use client";

import { useEffect, useState } from "react";

import { Num } from "@/components/Gauge";
import { cx, fmt } from "@/components/ui";
import { api } from "@/lib/api";
import { EXAMPLE_MACHINES } from "@/lib/demo";
import { NUMERIC_FIELDS } from "@/lib/whatif";

/** Example machines as compact cards: the model's real score, the five readings at a glance, the one that matters lit. */
export function ExampleRail({ selected, onPick }: { selected: string | null; onPick: (id: string) => void }) {
  const [scores, setScores] = useState<Record<string, { p: number; over: boolean }>>({});

  useEffect(() => {
    let live = true;
    Promise.all(EXAMPLE_MACHINES.map((ex) => api.predict(ex.reading, { save: false }).then((r) => [ex.id, { p: r.probability, over: r.prediction === 1 }] as const)))
      .then((pairs) => { if (live) setScores(Object.fromEntries(pairs)); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  return (
    <section aria-labelledby="ex-h">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="ex-h" className="text-base font-semibold">Start from an example</h2>
        <p className="text-sm text-muted">Pick one, then adjust.</p>
      </div>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4">
        {EXAMPLE_MACHINES.map((ex, i) => {
          const on = selected === ex.id;
          const score = scores[ex.id];
          const focus = NUMERIC_FIELDS.find((f) => f.key === ex.focus)!;
          return (
            <button key={ex.id} type="button" aria-pressed={on} onClick={() => onPick(ex.id)}
              aria-label={`${ex.label}: ${ex.short}${score ? ` Model score ${(score.p * 100).toFixed(1)}%.` : ""}`}
              style={{ ["--d" as string]: `${i * 60}ms` }}
              className={cx("anim-rise lift group flex w-60 shrink-0 snap-start flex-col rounded-xl p-4 text-left ring-2 transition-[background-color,box-shadow] duration-150 sm:w-auto",
                on ? "bg-accent text-on-accent ring-accent shadow-lg shadow-accent/20 dark:shadow-none" : "card ring-transparent hover:ring-accent/30")}>
              <span className="flex items-start justify-between gap-3">
                <span className={cx("text-xs", on ? "text-on-accent/90" : "text-muted")}>{ex.tag}</span>
                <span className={cx("flex h-6 items-center", score?.over && "text-signal")}>
                  {score ? <Num value={(score.p * 100).toFixed(1)} className="text-xl" suffix="%" /> : <span className="font-mono text-xs opacity-50">…</span>}
                </span>
              </span>
              <span className="mt-3 text-[15px] font-semibold leading-snug">{ex.label}</span>
              <span className={cx("mt-1 text-[13px] leading-snug", on ? "text-on-accent/90" : "text-muted")}>{ex.short}</span>

              {/* five readings as mini bars; the defining one lit */}
              <span aria-hidden className="mt-4 flex h-8 items-end gap-1.5">
                {NUMERIC_FIELDS.map((f) => {
                  const h = Math.max(0.12, (ex.reading[f.key] - f.min) / (f.max - f.min));
                  const lit = f.key === ex.focus;
                  return (
                    <span key={f.key} className="anim-grow-y flex-1 rounded-[3px]"
                      style={{ height: `${h * 100}%`, ["--d" as string]: `${i * 60 + 120}ms`,
                        background: lit ? (score?.over ? "var(--c-signal)" : on ? "var(--c-on-accent)" : "var(--c-accent)") : on ? "color-mix(in srgb, var(--c-on-ink) 22%, transparent)" : "var(--c-hairline)" }} />
                  );
                })}
              </span>
              <span className={cx("mt-2 flex justify-between text-xs", on ? "text-on-accent/90" : "text-muted")}>
                <span>{focus.label}</span>
                <span className={on ? "text-on-accent" : "text-ink"}>{fmt(ex.reading[focus.key], focus.digits)} {focus.unit}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
