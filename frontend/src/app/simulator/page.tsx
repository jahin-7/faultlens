"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { RangeSlider } from "@/components/bars";
import { CountingNumber, RiskGauge } from "@/components/Gauge";
import { PhysicsChecks } from "@/components/PhysicsChecks";
import { Label, PageHeader, SimTag, Widget, cx } from "@/components/ui";
import { EXAMPLE_MACHINES } from "@/lib/demo";
import { assess } from "@/lib/mockPredictor";
import type { MachineReading, ProductType } from "@/lib/types";

const CONTROLS = [
  { key: "air_temperature_k", label: "Air temperature", unit: "K", min: 295, max: 305, step: 0.1, digits: 1 },
  { key: "process_temperature_k", label: "Process temperature", unit: "K", min: 305, max: 314, step: 0.1, digits: 1 },
  { key: "rotational_speed_rpm", label: "Rotational speed", unit: "rpm", min: 1168, max: 2886, step: 1, digits: 0 },
  { key: "torque_nm", label: "Torque", unit: "Nm", min: 3.8, max: 76.6, step: 0.1, digits: 1 },
  { key: "tool_wear_min", label: "Tool wear", unit: "min", min: 0, max: 253, step: 1, digits: 0 },
] as const;

const LEVEL_STYLE = { Low: "bg-clear-soft text-clear", Moderate: "bg-ground text-ink-2", High: "bg-watch-soft text-watch", Critical: "bg-signal-soft text-signal" };

export default function SimulatorPage() {
  const [reading, setReading] = useState<MachineReading>(EXAMPLE_MACHINES[0].reading);
  const [preset, setPreset] = useState<string | null>("normal");
  const a = assess(reading);

  const set = (key: (typeof CONTROLS)[number]["key"], v: number) => {
    if (Number.isNaN(v)) return;
    setReading((r) => ({ ...r, [key]: v }));
    setPreset(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulator"
        sub="Explore how readings move a simulated risk index. Illustrative rules only - for real predictions use Analyze data."
        aside={<SimTag>Simulated scoring · not the model</SimTag>}
      />

      <div role="group" aria-label="Demo presets" className="flex flex-wrap gap-2">
        {EXAMPLE_MACHINES.map((ex) => (
          <button key={ex.id} type="button" aria-pressed={preset === ex.id} onClick={() => { setReading(ex.reading); setPreset(ex.id); }}
            className={cx("min-h-10 rounded-lg px-4 text-sm font-medium transition-colors duration-150", preset === ex.id ? "bg-accent-soft text-accent-ink ring-1 ring-accent/40" : "border border-hairline bg-panel text-ink-2 hover:bg-ground")}>
            {ex.label}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1.35fr_1fr]">
        <Widget aria-labelledby="sim-in">
          <h2 id="sim-in" className="text-base font-semibold">Operating measurements</h2>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline py-5">
            <p id="sim-type" className="text-sm font-semibold">Product type</p>
            <div role="group" aria-labelledby="sim-type" className="inline-flex rounded-lg bg-hairline/70 p-1">
              {(["L", "M", "H"] as ProductType[]).map((t) => (
                <button key={t} type="button" aria-pressed={reading.type === t} onClick={() => { setReading((r) => ({ ...r, type: t })); setPreset(null); }}
                  className={cx("size-10 rounded-md font-mono text-sm font-medium transition-colors", reading.type === t ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink")}>{t}</button>
              ))}
            </div>
          </div>
          {CONTROLS.map((c) => (
            <div key={c.key} className="border-b border-hairline py-5 last:border-0">
              <div className="flex items-center justify-between gap-4">
                <label htmlFor={`sim-${c.key}`} className="text-sm font-semibold">{c.label}</label>
                <div className="flex items-center gap-2">
                  <input type="number" aria-label={`${c.label} value`} min={c.min} max={c.max} step={c.step} value={reading[c.key]}
                    onChange={(e) => set(c.key, parseFloat(e.target.value))}
                    className="h-10 w-24 rounded-lg border border-hairline bg-panel text-center font-mono text-sm outline-none transition-[border-color,box-shadow] duration-150 focus:border-accent focus:ring-4 focus:ring-accent/15" />
                  <span className="w-8 text-sm text-muted">{c.unit}</span>
                </div>
              </div>
              <div className="mt-3">
                <RangeSlider id={`sim-${c.key}`} value={reading[c.key]} min={c.min} max={c.max} step={c.step}
                  onChange={(v) => set(c.key, v)} valueText={`${reading[c.key].toFixed(c.digits)} ${c.unit}`} />
              </div>
              <div className="flex justify-between text-xs text-muted"><span>{c.min}</span><span>{c.max}</span></div>
            </div>
          ))}
        </Widget>

        <div className="space-y-4 lg:sticky lg:top-6">
          <Widget aria-live="polite" aria-labelledby="sim-out" className="flex flex-col items-center gap-4">
            <div className="flex min-h-6 w-full items-start justify-between">
              <Label id="sim-out">Simulated risk index</Label>
              <span className={cx("rounded-lg px-2.5 py-0.5 text-xs", LEVEL_STYLE[a.riskLevel])}>{a.riskLevel}</span>
            </div>
            <div className="relative grid place-items-center">
              <RiskGauge key={preset ?? "custom"} value={a.riskIndex / 100} threshold={0.5} size={220} label={`Simulated risk index ${a.riskIndex} of 100`} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <CountingNumber value={a.riskIndex} digits={0} className={cx("text-[3rem] sm:text-[3.5rem]", a.riskLevel === "Critical" && "text-signal")} />
                <Label className="mt-1">of 100 · not a probability</Label>
              </div>
            </div>
            <p className="text-center text-lg font-semibold">{a.headline}</p>
            <p className="rounded-lg bg-ground px-4 py-3 text-center text-xs text-ink-2">Simulated assessment - illustrative rules only. No trained ML model is used on this page.</p>
          </Widget>

          <Widget aria-labelledby="sim-cond">
            <Label id="sim-cond">Contributing conditions</Label>
            {a.contributingConditions.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No demo rule is triggered at these settings.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {a.contributingConditions.map((c, i) => (
                  <li key={c.label} className="anim-rise flex gap-2.5 text-sm" style={{ ["--d" as string]: `${i * 60}ms` }}>
                    <span aria-hidden className={cx("mt-1.5 size-2 shrink-0 rounded-full", c.severity === "danger" ? "anim-pulse bg-signal" : "bg-accent")} />
                    <span><span className="font-semibold">{c.label}</span> <span className="text-muted">· {c.reason}</span></span>
                  </li>
                ))}
              </ul>
            )}
            <Label className="mb-2 mt-5">Suggested actions</Label>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-2">{a.suggestedActions.map((s) => <li key={s}>{s}</li>)}</ol>
          </Widget>

          <Widget aria-labelledby="sim-phys"><Label id="sim-phys" className="mb-4">Physics checks</Label><PhysicsChecks reading={reading} /></Widget>
        </div>
      </div>

      <details className="group rounded-[var(--radius-widget)] bg-panel px-6">
        <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold">
          How is the simulated index calculated?
          <ChevronDown aria-hidden size={18} className="text-muted transition-transform duration-200 group-open:rotate-180" />
        </summary>
        <p className="max-w-[70ch] pb-6 text-sm leading-relaxed text-ink-2">
          Tool wear over 150 min, tool strain near the per-type limit, power outside 3.5-9 kW, and a temperature gap under 8.6 K at low speed each add points; two or more together add a small penalty. Bands 25 / 50 / 75 split Low, Moderate, High and Critical. These rules exist for the demo only and were never trained or validated. To score readings with the trained model, use{" "}
          <Link href="/analyze" className="font-medium underline underline-offset-2">Analyze data</Link>.
        </p>
      </details>
    </div>
  );
}
