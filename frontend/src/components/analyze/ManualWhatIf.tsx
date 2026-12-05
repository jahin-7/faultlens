"use client";

import { Bookmark, ChevronDown, Pin, PinOff, RotateCcw, Save, Wand2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { RangeSlider } from "@/components/bars";
import { CountingNumber, Num, RiskGauge } from "@/components/Gauge";
import { PhysicsChecks } from "@/components/PhysicsChecks";
import { Button, ErrorNote, Label, StatusPill, Widget, cx, fmt, statusFor } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { EXAMPLE_MACHINES, FIELD_EXAMPLES, TYPE_EXAMPLES } from "@/lib/demo";
import { useApi, useAuth } from "@/lib/hooks";
import type { MachineReading, ProductType, SweepResponse } from "@/lib/types";
import { fixesFor, NUMERIC_FIELDS, type NumericField } from "@/lib/whatif";

import { ExampleRail } from "./ExampleRail";
import { RiskStrip } from "./RiskStrip";

const DEBOUNCE_MS = 220;

function same(a: MachineReading, b: MachineReading) {
  return (Object.keys(a) as (keyof MachineReading)[]).every((k) => a[k] === b[k]);
}

export function ManualWhatIf({ initial, initialLabel }: { initial: MachineReading; initialLabel?: string }) {
  const { user } = useAuth();
  const reference = useApi(api.reference);
  const [reading, setReading] = useState<MachineReading>(initial);
  const [label, setLabel] = useState(initialLabel ?? EXAMPLE_MACHINES[0].label);
  const [example, setExample] = useState<string | null>(initialLabel ? null : EXAMPLE_MACHINES[0].id);
  const [raw, setRaw] = useState<Partial<Record<NumericField, string>>>({});
  const [sweep, setSweep] = useState<{ for: MachineReading; data: SweepResponse } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [baseline, setBaseline] = useState<{ reading: MachineReading; probability: number; label: string } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const outOfRange = NUMERIC_FIELDS.some((f) => reading[f.key] < f.min || reading[f.key] > f.max);

  // Live scoring: every change re-runs the model (debounced); stale requests are cancelled.
  useEffect(() => {
    if (outOfRange) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      api.sweep(reading, ctrl.signal)
        .then((data) => { setSweep({ for: reading, data }); setError(null); })
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === "AbortError") return;
          setError(e instanceof ApiError ? e.message : "Prediction failed.");
        });
    }, DEBOUNCE_MS);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [reading, outOfRange]);

  const live = sweep?.data.base ?? null;
  const stale = !sweep || !same(sweep.for, reading);
  const threshold = sweep?.data.threshold ?? 0.4823;
  const fixes = useMemo(() => (sweep && !stale ? fixesFor(reading, sweep.data) : []), [sweep, stale, reading]);

  function update(next: Partial<MachineReading>, rawPatch: Partial<Record<NumericField, string>> = {}) {
    setReading((r) => ({ ...r, ...next }));
    setRaw((r) => ({ ...r, ...rawPatch }));
    setExample(null);
    setSaved(null);
  }

  function pick(id: string) {
    const ex = EXAMPLE_MACHINES.find((e) => e.id === id)!;
    setReading(ex.reading);
    setRaw({});
    setExample(id);
    setLabel(ex.label);
    setSaved(null);
  }

  async function save() {
    setSaving(true);
    try {
      await api.predict(reading, { label: label || "Manual entry" });
      setSaved("Saved to your history.");
    } catch (e) {
      setSaved(e instanceof ApiError ? e.message : "Couldn't save.");
    } finally {
      setSaving(false);
    }
  }

  const prob = live?.probability ?? 0;
  const over = !!live && live.prediction === 1;

  return (
    <div className="space-y-4">
      <ExampleRail selected={example} onPick={pick} />

      <div className="grid items-start gap-4 lg:grid-cols-[1.3fr_1fr]">
        {/* Readings */}
        <Widget aria-labelledby="readings-h">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="readings-h" className="text-base font-semibold">Your machine</h2>
              <p className="mt-1 text-sm text-muted">Drag or type. Results update as you go.</p>
            </div>
            <Button variant="light" className="min-h-9 px-3 text-xs" onClick={() => { setReading(initial); setRaw({}); setExample(initialLabel ? null : EXAMPLE_MACHINES[0].id); }}>
              <RotateCcw aria-hidden size={14} /> Reset
            </Button>
          </div>
          <label className="mt-4 block">
            <span className="text-xs font-medium text-muted">Name (for your history)</span>
            <input value={label} onChange={(e) => setLabel(e.target.value.slice(0, 80))} placeholder="e.g. Mill 3 · night shift"
              className="mt-1 h-10 w-full rounded-lg border border-hairline bg-panel px-4 text-sm outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted focus:border-accent focus:ring-4 focus:ring-accent/15" />
          </label>

          <div className="mt-2 flex flex-wrap items-start justify-between gap-4 border-b border-hairline py-5">
            <div className="min-w-[12rem] flex-1">
              <p id="type-l" className="text-sm font-semibold">Product type</p>
              <p className="mt-1 text-[13px] text-muted">{TYPE_EXAMPLES}</p>
            </div>
            <div role="group" aria-labelledby="type-l" className="inline-flex rounded-lg bg-hairline/70 p-1">
              {(["L", "M", "H"] as ProductType[]).map((t) => {
                const p = sweep?.data.sweeps.type.find((x) => x.value === t)?.probability;
                return (
                  <button key={t} type="button" aria-pressed={reading.type === t} onClick={() => update({ type: t })}
                    aria-label={`Type ${t}${p !== undefined ? `, ${(p * 100).toFixed(0)}% with these readings` : ""}`}
                    className={cx("flex min-w-12 flex-col items-center rounded-lg px-3 py-1.5 font-mono text-sm font-medium transition-colors", reading.type === t ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink")}>
                    {t}
                    {p !== undefined && <span className={cx("text-[11px] font-normal", p >= threshold ? "text-signal" : "opacity-60")}>{(p * 100).toFixed(0)}%</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {NUMERIC_FIELDS.map((f) => {
            const stats = reference.data?.fields[f.key]?.all;
            const value = reading[f.key];
            const bad = value < f.min || value > f.max;
            const status = !stats || bad ? null : value < stats.p05 ? "Unusually low" : value > stats.p95 ? "Unusually high" : "Typical";
            return (
              <div key={f.key} className="border-b border-hairline py-5 last:border-0">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <label htmlFor={f.key} className="text-sm font-semibold">{f.label}</label>
                    <p className="mt-1 text-[13px] text-muted">{FIELD_EXAMPLES[f.key]}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input id={f.key} type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step}
                      value={raw[f.key] ?? String(value)} aria-invalid={bad} aria-describedby={`${f.key}-hint`}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        update(Number.isNaN(v) ? {} : { [f.key]: v }, { [f.key]: e.target.value });
                      }}
                      className={cx("h-11 w-28 rounded-lg border bg-panel text-center font-mono text-[0.9375rem] outline-none transition-[border-color,box-shadow] duration-150 focus:ring-4", bad ? "border-signal text-signal ring-4 ring-signal/15" : "border-hairline focus:border-accent focus:ring-accent/15")} />
                    <span className="w-8 text-sm text-muted">{f.unit}</span>
                  </div>
                </div>
                <div className="mt-4">
                  <RangeSlider value={value} min={f.min} max={f.max} step={f.step}
                    band={stats ? { p05: stats.p05, p95: stats.p95 } : undefined}
                    onChange={(v) => { const r = Number(v.toFixed(f.digits)); update({ [f.key]: r }, { [f.key]: String(r) }); }}
                    label={`${f.label} slider`} valueText={`${value} ${f.unit}`} describedBy={`${f.key}-hint`} />
                  <RiskStrip points={sweep?.data.sweeps[f.key]} threshold={threshold} min={f.min} max={f.max} value={value} stale={stale} />
                </div>
                <p id={`${f.key}-hint`} className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  {bad ? (
                    <span className="text-signal">Outside the dataset range ({f.min}–{f.max} {f.unit}); the model won&apos;t score it.</span>
                  ) : status && stats ? (
                    <>
                      <span className={cx("rounded-lg px-2 py-0.5 text-xs", status === "Typical" ? "bg-clear-soft text-clear" : "bg-watch-soft text-watch")}>{status}</span>
                      <span>Typical {fmt(stats.p05, f.digits)}–{fmt(stats.p95, f.digits)} {f.unit}</span>
                    </>
                  ) : null}
                </p>
              </div>
            );
          })}
          <p className="mt-4 flex items-center gap-3 text-xs text-muted">
            <span aria-hidden className="inline-flex h-2.5 w-16 overflow-hidden rounded-full"><span className="flex-1 bg-accent/10" /><span className="flex-1 bg-accent/20" /><span className="flex-1 bg-signal/25" /><span className="flex-1 bg-signal/45" /></span>
            Strip under each slider: the model&apos;s risk across that reading&apos;s range, with your other readings held fixed. Red is over the line.
          </p>
        </Widget>

        {/* Live result + tools */}
        <div className="space-y-4 lg:sticky lg:top-6">
          <Widget dark aria-live="polite" aria-labelledby="result-h" className="flex flex-col items-center gap-4">
            <div className="flex min-h-6 w-full items-start justify-between">
              <Label dark id="result-h">Live failure probability</Label>
              {live && !outOfRange ? <StatusPill status={statusFor(prob, threshold)} /> : null}
            </div>
            <div className="relative grid place-items-center">
              <RiskGauge value={outOfRange ? 0 : prob} threshold={threshold} size={240} label={live ? `${(prob * 100).toFixed(1)}% failure probability` : "Scoring"} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                {live && !outOfRange ? (
                  <CountingNumber value={prob * 100} redAbove={threshold * 100} className="text-[3rem] sm:text-[3.5rem]" />
                ) : (
                  <span className="font-mono text-sm text-muted">{outOfRange ? "out of range" : "scoring…"}</span>
                )}
                <Label dark className="mt-2">line {(threshold * 100).toFixed(1)}%</Label>
              </div>
            </div>
            <p className="text-center text-lg font-semibold">{!live || outOfRange ? "—" : over ? "Flag for inspection" : "Below the decision line · no action"}</p>
            <p className="text-center text-xs text-muted">{live?.model_version ?? "faultlens"} · calibrated probability on synthetic AI4I data</p>
            <div className="flex w-full flex-wrap justify-center gap-2">
              {user ? (
                <button type="button" onClick={() => void save()} disabled={saving || !live || outOfRange}
                  className="inline-flex min-h-10 items-center gap-2 btn-sheen rounded-lg bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-hover transition-transform active:scale-[0.98] disabled:opacity-40">
                  <Save aria-hidden size={15} /> {saving ? "Saving…" : "Save to history"}
                </button>
              ) : (
                <Link href="/signin" className="inline-flex min-h-10 items-center gap-2 btn-sheen rounded-lg bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-hover">
                  <Bookmark aria-hidden size={15} /> Sign in to save
                </Link>
              )}
              <button type="button" disabled={!live || outOfRange}
                onClick={() => setBaseline(baseline ? null : { reading, probability: prob, label: label || "Baseline" })}
                className="inline-flex min-h-10 items-center gap-2 rounded-full border border-hairline bg-panel px-4 text-sm font-medium text-ink hover:bg-ground transition-transform active:scale-[0.98] disabled:opacity-40">
                {baseline ? <><PinOff aria-hidden size={15} /> Unpin</> : <><Pin aria-hidden size={15} /> Pin to compare</>}
              </button>
            </div>
            {saved && <p role="status" className="text-xs text-muted">{saved}</p>}
          </Widget>

          {error && <ErrorNote>{error}</ErrorNote>}

          {baseline && live && (
            <Widget className="anim-rise" aria-labelledby="cmp-h">
              <Label id="cmp-h">Compared with “{baseline.label}”</Label>
              <div className="mt-3 flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs text-muted">Pinned</p>
                  <Num value={(baseline.probability * 100).toFixed(1)} className="text-3xl" suffix="%" />
                </div>
                <div className={cx("rounded-lg px-3 py-1 font-mono text-sm", prob - baseline.probability > 0.005 ? "bg-signal-soft text-signal" : prob - baseline.probability < -0.005 ? "bg-clear-soft text-clear" : "bg-ground text-muted")}>
                  {prob - baseline.probability >= 0 ? "+" : "−"}{Math.abs((prob - baseline.probability) * 100).toFixed(1)} pts
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted">Now</p>
                  <Num value={(prob * 100).toFixed(1)} className={cx("text-3xl", over && "text-signal")} suffix="%" />
                </div>
              </div>
              <ul className="mt-4 space-y-1.5 text-sm">
                {baseline.reading.type !== reading.type && <li className="flex justify-between gap-3"><span className="text-muted">Product type</span><span className="font-mono">{baseline.reading.type} → {reading.type}</span></li>}
                {NUMERIC_FIELDS.filter((f) => baseline.reading[f.key] !== reading[f.key]).map((f) => (
                  <li key={f.key} className="flex justify-between gap-3"><span className="text-muted">{f.label}</span><span className="font-mono">{fmt(baseline.reading[f.key], f.digits)} → {fmt(reading[f.key], f.digits)} {f.unit}</span></li>
                ))}
                {same(baseline.reading, reading) && <li className="text-muted">Change a reading to compare.</li>}
              </ul>
            </Widget>
          )}

          {over && !stale && (
            <Widget className="anim-rise" aria-labelledby="fix-h">
              <Label id="fix-h" className="flex items-center gap-2"><Wand2 aria-hidden size={13} /> What would bring it under the line?</Label>
              {fixes.length === 0 ? (
                <p className="mt-3 text-sm text-muted">No single change within the dataset&apos;s ranges brings this machine under the line. Several readings would need to change together.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {fixes.slice(0, 4).map((fx, i) => (
                    <li key={fx.field} className="anim-rise" style={{ ["--d" as string]: `${i * 70}ms` }}>
                      <button type="button"
                        onClick={() => fx.field === "type" ? update({ type: fx.to as ProductType }) : update({ [fx.field]: fx.to as number }, { [fx.field]: String(fx.to) })}
                        className="flex w-full items-center justify-between gap-3 rounded-lg bg-ground px-4 py-3 text-left text-sm transition-colors hover:bg-hairline">
                        <span>
                          <span className="font-semibold">{fx.field === "type" ? `Make it type ${fx.to}` : `${fx.label}: ${fx.from} → ${fx.to} ${fx.unit}`}</span>
                          <span className="block text-xs text-muted">Model gives {(fx.probability * 100).toFixed(1)}% · tap to try</span>
                        </span>
                        <span className="font-mono text-xs text-clear">−{((prob - fx.probability) * 100).toFixed(0)} pts</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted">One reading at a time, others unchanged. Shows how the model responds — not a guaranteed repair.</p>
            </Widget>
          )}

          <Widget aria-labelledby="checks-h">
            <Label id="checks-h" className="mb-4">Physics checks</Label>
            <PhysicsChecks reading={reading} />
          </Widget>
        </div>
      </div>

      <details className="group rounded-[var(--radius-widget)] bg-panel px-6">
        <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold">
          How the dataset defines a machine failure
          <ChevronDown aria-hidden size={18} className="text-muted transition-transform duration-200 group-open:rotate-180" />
        </summary>
        <ul className="space-y-3 pb-4">
          {(reference.data?.failure_modes ?? []).map((m) => (
            <li key={m.code} className="grid grid-cols-[3.5rem_1fr] gap-3 text-sm">
              <span className="font-mono font-medium">{m.code}</span>
              <span><span className="font-semibold">{m.name}.</span> <span className="text-ink-2">{m.rule}</span></span>
            </li>
          ))}
        </ul>
        <p className="pb-6 text-xs text-muted">
          Source: <a href={reference.data?.source_url} className="underline underline-offset-2" target="_blank" rel="noreferrer">UCI AI4I 2020 dataset description</a>. The model never sees these rules or the failure labels; it learned from the six readings alone.
        </p>
      </details>

      {/* Phone: the live result stays in reach while scrolling the sliders */}
      {live && !outOfRange && (
        <div className="fixed inset-x-3 bottom-4 z-30 flex items-center justify-between gap-3 anim-rise rounded-xl border border-hairline bg-panel/95 py-2 pl-5 pr-20 text-ink shadow-lg backdrop-blur-md lg:hidden" aria-hidden>
          <span className="text-xs text-muted">Live</span>
          <Num value={(prob * 100).toFixed(1)} className={cx("text-2xl", over && "text-signal")} suffix="%" />
          <span className={cx("text-xs", over ? "text-signal" : "text-muted")}>{over ? "Inspect" : "OK"}</span>
        </div>
      )}
    </div>
  );
}
