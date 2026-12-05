"use client";

import { ArrowRight, Bell } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { EmptyState, PageHeader, Widget, cx } from "@/components/ui";
import { DEMO_ALERTS, type AlertSeverity } from "@/lib/demo";
import { useIsDemo } from "@/lib/hooks";

const LEVELS: ("All" | AlertSeverity)[] = ["All", "Critical", "High", "Moderate", "Low"];
const DOT: Record<AlertSeverity, string> = { Critical: "anim-pulse bg-signal", High: "bg-accent", Moderate: "bg-muted", Low: "bg-faint" };

function AlertsContent() {
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("All");
  const alerts = DEMO_ALERTS.filter((a) => level === "All" || a.severity === level);
  return (
    <div className="space-y-6">
      <PageHeader title="Alerts" sub="Sample alerts - not connected to real equipment, and nobody is notified." />
      <div role="group" aria-label="Filter by severity" className="inline-flex flex-wrap rounded-full bg-panel p-1">
        {LEVELS.map((l) => {
          const count = l === "All" ? DEMO_ALERTS.length : DEMO_ALERTS.filter((a) => a.severity === l).length;
          return (
            <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)}
              className={cx("min-h-9 rounded-lg px-4 text-sm font-medium transition-colors duration-150", level === l ? "bg-accent text-on-accent" : "text-ink-2 hover:bg-ground")}>
              {l} <span className={cx("ml-1 font-mono text-xs", level === l ? "text-on-accent/90" : "text-muted")}>{count}</span>
            </button>
          );
        })}
      </div>
      <Widget className="p-2 sm:p-3" aria-label="Alert list">
        <ul>
          {alerts.map((a, i) => (
            <li key={`${level}-${a.id}`} className="anim-rise" style={{ ["--d" as string]: `${i * 60}ms` }}>
              <Link href={`/machines/${a.machineId}`} className="group flex items-start gap-4 rounded-xl p-4 transition-colors hover:bg-ground">
                <span aria-hidden className={cx("mt-1.5 size-2.5 shrink-0 rounded-full", DOT[a.severity])} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline gap-x-3">
                    <span className="font-semibold">{a.condition}</span>
                    <span className="font-mono text-xs text-muted">{a.severity} · {a.machineId}</span>
                  </p>
                  <p className="mt-1 text-sm text-ink-2">{a.detail}</p>
                </div>
                <span className="flex items-center gap-2 font-mono text-xs text-muted">
                  {a.time} <span className="sr-only">sample time</span>
                  <ArrowRight aria-hidden size={14} className="transition-transform duration-150 group-hover:translate-x-1" />
                </span>
              </Link>
            </li>
          ))}
          {alerts.length === 0 && <li className="p-8 text-center text-muted">No {level.toLowerCase()} alerts in the sample.</li>}
        </ul>
      </Widget>
    </div>
  );
}

export default function AlertsPage() {
  if (useIsDemo()) return <AlertsContent />;
  return (
    <div className="space-y-6">
      <PageHeader title="Alerts" sub="Machines that cross the decision line appear here." />
      <EmptyState icon={<Bell aria-hidden size={22} />} title="No alerts">
        You&apos;ll see an alert when a machine you monitor passes the 48.2% decision line. Nothing has yet.
      </EmptyState>
    </div>
  );
}
