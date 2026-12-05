"use client";

import { ArrowRight, Search, Server } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ProbabilityBar } from "@/components/bars";
import { Button, ButtonLink, EmptyState, ErrorNote, PageHeader, Skeleton, StatusPill, Widget, cx, fmt, statusFor, type Status } from "@/components/ui";
import { useFleet } from "@/lib/fleet";
import { useIsDemo } from "@/lib/hooks";

const FILTERS: { id: "all" | Status; label: string }[] = [
  { id: "all", label: "All" },
  { id: "inspect", label: "Inspect" },
  { id: "watch", label: "Watch" },
  { id: "clear", label: "Clear" },
];

function MachinesContent() {
  const fleet = useFleet();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | Status>("all");
  const machines = (fleet.data ?? []).filter((m) => {
    const q = query.trim().toLowerCase();
    const matches = !q || m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q) || m.line.toLowerCase().includes(q);
    return matches && (filter === "all" || statusFor(m.prediction.probability, m.prediction.threshold) === filter);
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Machines" sub="Six simulated CNC mills, scored by the trained model. Select one for its readings and trends." />

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1 sm:max-w-sm">
          <span className="sr-only">Search machines</span>
          <Search aria-hidden size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by ID, line or job"
            className="h-10 w-full rounded-lg border border-hairline bg-panel pl-10 pr-4 text-sm outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted focus:border-accent focus:ring-4 focus:ring-accent/15"
          />
        </label>
        <div role="group" aria-label="Filter by status" className="inline-flex rounded-full bg-panel p-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cx("min-h-9 rounded-lg px-4 text-sm font-medium transition-colors duration-150", filter === f.id ? "bg-accent text-on-accent" : "text-ink-2 hover:bg-ground")}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {fleet.error && (<div className="space-y-3"><ErrorNote>{fleet.error}</ErrorNote><Button variant="light" onClick={fleet.reload}>Try again</Button></div>)}
      {fleet.loading && <Skeleton className="h-96" />}

      {fleet.data && (
        <Widget className="overflow-x-auto p-2 sm:p-4" aria-label="Machine list">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th scope="col" className="px-3 py-3 font-medium">Machine</th>
                <th scope="col" className="px-3 py-3 font-medium">Line · type</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">Air K</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">Process K</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">rpm</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">Torque Nm</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">Wear min</th>
                <th scope="col" className="w-48 px-3 py-3 font-medium">Failure probability</th>
                <th scope="col" className="px-3 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {machines.map((m, i) => (
                <tr key={m.id} className="anim-rise border-t border-hairline transition-colors hover:bg-ground" style={{ ["--d" as string]: `${i * 60}ms` }}>
                  <td className="px-3 py-3">
                    <Link href={`/machines/${m.id}`} className="font-medium underline-offset-4 hover:underline">{m.id}</Link>
                    <div className="text-xs text-muted">{m.name}</div>
                  </td>
                  <td className="px-3 py-3 text-ink-2">{m.line} · {m.reading.type}</td>
                  <td className="px-3 py-3 text-right font-mono">{fmt(m.reading.air_temperature_k, 1)}</td>
                  <td className="px-3 py-3 text-right font-mono">{fmt(m.reading.process_temperature_k, 1)}</td>
                  <td className="px-3 py-3 text-right font-mono">{fmt(m.reading.rotational_speed_rpm)}</td>
                  <td className="px-3 py-3 text-right font-mono">{fmt(m.reading.torque_nm, 1)}</td>
                  <td className="px-3 py-3 text-right font-mono">{m.reading.tool_wear_min}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <ProbabilityBar value={m.prediction.probability} threshold={m.prediction.threshold} className="flex-1" delay={i * 70} />
                      <span className={cx("w-14 text-right font-mono", m.prediction.prediction === 1 && "text-signal")}>{(m.prediction.probability * 100).toFixed(1)}%</span>
                    </div>
                  </td>
                  <td className="px-3 py-3"><StatusPill status={statusFor(m.prediction.probability, m.prediction.threshold)} /></td>
                </tr>
              ))}
              {machines.length === 0 && (
                <tr><td colSpan={9} className="px-3 py-10 text-center text-muted">No machines match. Clear the search or pick another status.</td></tr>
              )}
            </tbody>
          </table>
        </Widget>
      )}
    </div>
  );
}

export default function MachinesPage() {
  if (useIsDemo()) return <MachinesContent />;
  return (
    <div className="space-y-6">
      <PageHeader title="Machines" sub="Machines your account monitors appear here." />
      <EmptyState icon={<Server aria-hidden size={22} />} title="No machines yet"
        actions={<ButtonLink href="/analyze">Check a machine <ArrowRight aria-hidden size={16} /></ButtonLink>}>
        This account isn&apos;t monitoring any machines. Score readings in Analyze data to see a machine&apos;s risk.
      </EmptyState>
    </div>
  );
}
