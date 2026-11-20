"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useState } from "react";

import { RangeBar } from "@/components/bars";
import { CountingNumber, DotRing } from "@/components/DotMatrix";
import { PhysicsChecks } from "@/components/PhysicsChecks";
import { Button, ErrorNote, Label, ModelTag, PageHeader, SimTag, Skeleton, StatusPill, Widget, cx, fmt, statusFor } from "@/components/ui";
import { api } from "@/lib/api";
import { DEMO_ALERTS } from "@/lib/demo";
import { useFleet } from "@/lib/fleet";
import { useApi } from "@/lib/hooks";

const FIELDS = [
  { key: "air_temperature_k", label: "Air temperature", unit: "K", digits: 1 },
  { key: "process_temperature_k", label: "Process temperature", unit: "K", digits: 1 },
  { key: "rotational_speed_rpm", label: "Rotational speed", unit: "rpm", digits: 0 },
  { key: "torque_nm", label: "Torque", unit: "Nm", digits: 1 },
  { key: "tool_wear_min", label: "Tool wear", unit: "min", digits: 0 },
] as const;

const SERIES = [
  { id: "wear", label: "Tool wear", unit: "min", limit: 200 },
  { id: "torque", label: "Torque", unit: "Nm", limit: null },
  { id: "airK", label: "Air temp.", unit: "K", limit: null },
] as const;

export function MachineDetail({ id }: { id: string }) {
  const fleet = useFleet();
  const reference = useApi(api.reference);
  const [series, setSeries] = useState<(typeof SERIES)[number]["id"]>("wear");
  const m = fleet.data?.find((x) => x.id === id);

  if (fleet.loading) return <Skeleton className="h-[600px]" />;
  if (fleet.error) return <div className="space-y-3"><ErrorNote>{fleet.error}</ErrorNote><Button variant="light" onClick={fleet.reload}>Try again</Button></div>;
  if (!m) {
    return (
      <div className="space-y-4">
        <PageHeader title="Machine not found" sub={`There is no machine called ${id} in the sample fleet.`} />
        <Link href="/machines" className="text-sm font-medium underline underline-offset-4">Back to machines</Link>
      </div>
    );
  }

  const p = m.prediction;
  const s = SERIES.find((x) => x.id === series)!;
  const data = m.history[series].map((v, i) => ({ t: i - 23, v }));
  const alerts = DEMO_ALERTS.filter((a) => a.machineId === m.id);

  return (
    <div className="space-y-6">
      <Link href="/machines" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink">
        <ArrowLeft aria-hidden size={16} /> Machines
      </Link>
      <PageHeader
        title={`${m.id} · ${m.name}`}
        sub={`${m.line} · product type ${m.reading.type}. Readings are simulated; the probability comes from the trained model.`}
        aside={<div className="flex flex-wrap gap-2"><SimTag>Simulated readings</SimTag><ModelTag version={p.model_version} /></div>}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Widget dark className="flex flex-col items-center gap-5" aria-label="Failure probability">
          <div className="flex w-full items-start justify-between"><Label dark>Failure probability</Label><StatusPill status={statusFor(p.probability, p.threshold)} /></div>
          <div className="relative grid place-items-center">
            <DotRing value={p.probability} threshold={p.threshold} size={260} label={`${(p.probability * 100).toFixed(1)}% failure probability`} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <CountingNumber value={p.probability * 100} className={cx("text-[3rem] sm:text-[3.75rem]", p.prediction ? "text-signal" : "text-white")} />
              <Label dark className="mt-2">decision line {(p.threshold * 100).toFixed(1)}%</Label>
            </div>
          </div>
          <div className="w-full"><Label dark className="mb-3">Physics checks</Label><PhysicsChecks reading={m.reading} dark /></div>
        </Widget>

        <div className="space-y-4">
          <Widget aria-labelledby="readings-h">
            <Label id="readings-h">Readings vs typical machines</Label>
            <ul className="mt-4 space-y-5">
              {FIELDS.map((f, i) => {
                const value = m.reading[f.key];
                const stats = reference.data?.fields[f.key]?.all;
                const unusual = stats && (value < stats.p05 || value > stats.p95);
                return (
                  <li key={f.key} className="anim-rise" style={{ ["--d" as string]: `${i * 70}ms` }}>
                    <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-medium">{f.label}</span>
                      <span className="font-mono">{fmt(value, f.digits)} <span className="text-muted">{f.unit}</span>{unusual && <span className="ml-2 text-watch">unusual</span>}</span>
                    </div>
                    {stats ? <RangeBar value={value} min={stats.min} max={stats.max} p05={stats.p05} p95={stats.p95} /> : <Skeleton className="h-2" />}
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-xs text-muted">Grey band: where 90% of the 10,000 AI4I machines fall.</p>
          </Widget>

          <Widget aria-labelledby="trend-h">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Label id="trend-h">Last 24 sample readings</Label>
              <div role="tablist" aria-label="Signal" className="inline-flex rounded-full bg-ground p-1">
                {SERIES.map((x) => (
                  <button key={x.id} role="tab" type="button" aria-selected={series === x.id} onClick={() => setSeries(x.id)}
                    className={cx("min-h-8 rounded-full px-3 text-xs font-medium transition-colors", series === x.id ? "bg-ink text-on-ink" : "text-ink-2 hover:bg-hairline")}>
                    {x.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-4 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart key={series} data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid stroke="var(--c-hairline)" vertical={false} />
                  <XAxis dataKey="t" tick={{ fontSize: 11, fill: "var(--c-muted)" }} tickLine={false} axisLine={false} interval={5} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--c-muted)" }} tickLine={false} axisLine={false} domain={["auto", "auto"]} />
                  <Tooltip formatter={(v) => [`${v} ${s.unit}`, s.label]} labelFormatter={(t) => `${Math.abs(Number(t))} readings ago`} contentStyle={{ borderRadius: 16, border: "none", background: "var(--c-panel)", color: "var(--c-ink)", boxShadow: "0 10px 30px rgba(0,0,0,.25)" }} />
                  {s.limit && <ReferenceLine y={s.limit} stroke="var(--c-signal)" strokeDasharray="4 4" label={{ value: `${s.limit} ${s.unit}`, fill: "var(--c-signal)", fontSize: 11, position: "insideTopLeft" }} />}
                  <Line type="monotone" dataKey="v" stroke="var(--c-ink)" strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: "var(--c-signal)" }} isAnimationActive animationDuration={1200} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Widget>

          <Widget aria-labelledby="malerts-h">
            <Label id="malerts-h">Sample alerts for {m.id}</Label>
            {alerts.length === 0 ? <p className="mt-3 text-sm text-muted">No sample alerts for this machine.</p> : (
              <ul className="mt-2 divide-y divide-hairline">
                {alerts.map((a) => (
                  <li key={a.id} className="flex gap-3 py-3 text-sm">
                    <span className="w-20 shrink-0 font-mono text-xs uppercase tracking-[0.08em] text-muted">{a.severity}</span>
                    <span><span className="font-medium">{a.condition}.</span> <span className="text-muted">{a.detail}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Widget>
        </div>
      </div>
    </div>
  );
}
