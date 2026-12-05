"use client";

import { ArrowRight, ScanSearch } from "lucide-react";
import Link from "next/link";

import { ColumnBars, ProbabilityBar } from "@/components/bars";
import { CountingNumber, RiskGauge } from "@/components/Gauge";
import { Button, ButtonLink, EmptyState, ErrorNote, Label, PageHeader, Skeleton, StatusPill, Widget, statusFor } from "@/components/ui";
import { DEMO_ALERTS } from "@/lib/demo";
import { useFleet } from "@/lib/fleet";
import { useAuth, useIsDemo } from "@/lib/hooks";

const SEVERITY_DOT: Record<string, string> = { Critical: "bg-signal", High: "bg-watch", Moderate: "bg-accent", Low: "bg-faint" };

function OverviewContent() {
  const fleet = useFleet();
  const machines = fleet.data ?? [];
  const threshold = machines[0]?.prediction.threshold ?? 0.482;
  const counts = { inspect: 0, watch: 0, clear: 0 };
  machines.forEach((m) => counts[statusFor(m.prediction.probability, threshold)]++);
  const worst = machines[0];

  const title = fleet.loading
    ? "Checking the fleet…"
    : counts.inspect === 0
      ? "No machine needs you right now"
      : `${counts.inspect} machine${counts.inspect > 1 ? "s" : ""} need${counts.inspect > 1 ? "" : "s"} you now`;

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        sub="Sample fleet of six CNC mills. Readings are simulated; every probability comes from the trained model."
      />

      {fleet.error && (
        <div className="space-y-3">
          <ErrorNote>{fleet.error}</ErrorNote>
          <Button variant="light" onClick={fleet.reload}>Try again</Button>
        </div>
      )}

      {fleet.loading && (
        <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr_1fr]">
          <Skeleton className="h-[480px] lg:row-span-2" />
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
          <Skeleton className="h-56 lg:col-span-2" />
        </div>
      )}

      {worst && (
        <div className="cascade grid gap-4 lg:grid-cols-[1.15fr_1fr_1fr]">
          <Widget dark className="anim-rise flex flex-col justify-between gap-4 lg:row-span-2" aria-label="Highest-risk machine">
            <div className="flex items-start justify-between gap-3">
              <Label dark>{worst.id} · {worst.line} · type {worst.reading.type}</Label>
              <StatusPill status={statusFor(worst.prediction.probability, threshold)} />
            </div>
            <div className="relative mx-auto grid place-items-center">
              <RiskGauge
                value={worst.prediction.probability}
                threshold={threshold}
                size={300}
                label={`${worst.id}: ${(worst.prediction.probability * 100).toFixed(1)}% failure probability, decision line ${(threshold * 100).toFixed(1)}%`}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <CountingNumber value={worst.prediction.probability * 100} redAbove={threshold * 100} className="text-[3rem] sm:text-[3.75rem]" />
                <Label className="mt-1.5">% failure probability</Label>
              </div>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-medium">{worst.prediction.prediction ? "Inspect before the next run" : "Below the decision line"}</p>
                <p className="text-sm text-muted">{worst.name}</p>
              </div>
              <Link href={`/machines/${worst.id}`} className="btn-sheen group inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-on-accent shadow-sm transition-[background-color,transform] hover:bg-accent-hover active:scale-[0.97]">
                Open machine <ArrowRight aria-hidden size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
            </div>
          </Widget>

          <Widget className="anim-rise lift flex flex-col justify-between" aria-label="Fleet status">
            <Label>Fleet</Label>
            <CountingNumber value={machines.length} digits={0} className="mt-3 text-[3.5rem]" />
            <div className="mt-4 flex h-2 gap-1 overflow-hidden rounded-full">
              {(["inspect", "watch", "clear"] as const).map((s, i) =>
                counts[s] > 0 ? (
                  <span key={s} className={`anim-grow-x rounded-full ${s === "inspect" ? "bg-signal" : s === "watch" ? "bg-watch" : "bg-clear"}`} style={{ flex: counts[s], ["--d" as string]: `${200 + i * 120}ms` }} />
                ) : null,
              )}
            </div>
            <p className="mt-3 text-sm text-ink-2"><span className="font-medium text-signal">{counts.inspect} inspect</span> · <span className="text-watch">{counts.watch} watch</span> · <span className="text-clear">{counts.clear} clear</span></p>
          </Widget>

          <Widget className="anim-rise lift flex flex-col justify-between" aria-label={`Tool wear on ${worst.id}`} >
            <Label>Tool wear · {worst.id}</Label>
            <p className="mt-3"><CountingNumber value={worst.reading.tool_wear_min} digits={0} className="text-[3.5rem]" /> <span className="font-mono text-sm text-muted">min</span></p>
            <div className="mt-4">
              <ColumnBars values={worst.history.wear.slice(-10)} hot={worst.reading.tool_wear_min >= 200 ? 3 : 0} height={84} />
            </div>
            <p className="mt-2 text-xs text-muted">Last 10 sample readings</p>
          </Widget>

          <Widget className="anim-rise lg:col-span-2" aria-labelledby="ranked-h">
            <div className="flex items-baseline justify-between gap-3">
              <Label id="ranked-h">Ranked by failure probability</Label>
              <span className="text-xs text-muted">line {(threshold * 100).toFixed(1)}%</span>
            </div>
            <ul className="mt-3 divide-y divide-hairline">
              {machines.map((m, i) => (
                <li key={m.id} className="anim-rise" style={{ ["--d" as string]: `${150 + i * 70}ms` }}>
                  <Link href={`/machines/${m.id}`} className="group grid min-h-12 grid-cols-[5.5rem_1fr_4.5rem] items-center gap-4 rounded-lg px-2 py-2 transition-colors hover:bg-ground sm:grid-cols-[5.5rem_9rem_1fr_4.5rem_5.5rem]">
                    <span className="font-medium transition-colors group-hover:text-accent-ink">{m.id}</span>
                    <span className="hidden text-sm text-muted sm:block">{m.line} · {m.reading.type}</span>
                    <ProbabilityBar value={m.prediction.probability} threshold={threshold} delay={200 + i * 80} />
                    <span className={`text-right font-mono text-sm ${m.prediction.prediction ? "text-signal" : ""}`}>{(m.prediction.probability * 100).toFixed(1)}%</span>
                    <span className="hidden justify-end sm:flex"><StatusPill status={statusFor(m.prediction.probability, threshold)} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </Widget>
        </div>
      )}

      {worst && (
        <div className="cascade grid gap-4 lg:grid-cols-[1.15fr_2fr]">
          <Widget className="anim-rise flex flex-col justify-between gap-6" aria-label="Check a machine">
            <div>
              <Label>Your machines</Label>
              <p className="mt-3 text-xl font-semibold tracking-[-0.01em]">Score a machine of your own with the trained model.</p>
              <p className="mt-2 text-sm text-muted">Enter one machine&apos;s readings or upload a CSV of many.</p>
            </div>
            <ButtonLink href="/analyze">Check a machine <ArrowRight aria-hidden size={16} /></ButtonLink>
          </Widget>
          <Widget className="anim-rise" aria-labelledby="alerts-h">
            <div className="flex items-baseline justify-between gap-3">
              <Label id="alerts-h">Recent sample alerts</Label>
              <Link href="/alerts" className="text-sm font-medium underline underline-offset-4 decoration-faint hover:decoration-ink">All alerts</Link>
            </div>
            <ul className="mt-3 divide-y divide-hairline">
              {DEMO_ALERTS.slice(0, 4).map((a, i) => (
                <li key={a.id} className="anim-rise flex gap-3 py-3" style={{ ["--d" as string]: `${300 + i * 80}ms` }}>
                  <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 rounded-full ${SEVERITY_DOT[a.severity]} ${a.severity === "Critical" ? "anim-pulse" : ""}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm"><Link href={`/machines/${a.machineId}`} className="font-medium hover:underline">{a.machineId}</Link> · {a.condition}</p>
                    <p className="text-sm text-muted">{a.detail}</p>
                  </div>
                  <span className="font-mono text-xs text-muted">{a.time}</span>
                </li>
              ))}
            </ul>
          </Widget>
        </div>
      )}
    </div>
  );
}

/** The demo account sees the sample fleet; a new account starts empty. */
export default function OverviewPage() {
  const demo = useIsDemo();
  const { user } = useAuth();
  if (demo) return <OverviewContent />;
  return (
    <div className="space-y-6">
      <PageHeader title={`Welcome, ${user?.name.split(" ")[0] ?? "there"}`} sub="Your account is new, so there is nothing to rank yet." />
      <EmptyState icon={<ScanSearch aria-hidden size={22} />} title="No machines yet"
        actions={<><ButtonLink href="/analyze">Check a machine <ArrowRight aria-hidden size={16} /></ButtonLink><ButtonLink href="/model-lab" variant="light">See how the model was tested</ButtonLink></>}>
        Enter one machine&apos;s six readings or upload a CSV of many. Every check you save is kept in History.
      </EmptyState>
    </div>
  );
}
