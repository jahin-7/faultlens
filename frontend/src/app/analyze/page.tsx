"use client";

import { Download, FileUp, Search, SlidersHorizontal, Upload } from "lucide-react";
import { useMemo, useRef, useState, type DragEvent } from "react";

import { ManualWhatIf } from "@/components/analyze/ManualWhatIf";
import { ProbabilityBar } from "@/components/bars";
import { CountingNumber } from "@/components/Gauge";
import { Button, ErrorNote, Label, ModelTag, PageHeader, Skeleton, StatusPill, Widget, cx, fmt, statusFor } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { EXAMPLE_MACHINES } from "@/lib/demo";
import { useApi, useAuth } from "@/lib/hooks";
import type { BatchResponse, BatchRow, MachineReading } from "@/lib/types";

const CSV_HEADER = "Product ID,Type,Air temperature [K],Process temperature [K],Rotational speed [rpm],Torque [Nm],Tool wear [min]";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

type Loaded = { reading: MachineReading; label?: string; n: number };

export default function AnalyzePage() {
  const [tab, setTab] = useState<"manual" | "csv">("manual");
  const [loaded, setLoaded] = useState<Loaded>({ reading: EXAMPLE_MACHINES[0].reading, n: 0 });
  const info = useApi(api.modelInfo);

  function openInWhatIf(row: BatchRow) {
    setLoaded((l) => ({ reading: row.reading, label: row.product_id ?? `CSV line ${row.line}`, n: l.n + 1 }));
    setTab("manual");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="space-y-6 pb-20 lg:pb-0">
      <PageHeader
        title="Analyze data"
        sub="Score your own machine readings with the trained model. Explore one machine live, or upload a file of many."
        aside={<ModelTag version={info.data?.model_version} />}
      />
      <div role="tablist" aria-label="Input method" className="inline-flex rounded-lg bg-hairline/70 p-1">
        {([["manual", "One machine · live"], ["csv", "Upload CSV"]] as const).map(([id, label]) => (
          <button key={id} role="tab" type="button" aria-selected={tab === id} aria-controls={`panel-${id}`} onClick={() => setTab(id)}
            className={cx("min-h-10 rounded-lg px-5 text-sm font-medium transition-colors duration-150", tab === id ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>
      {/* Both panels stay mounted so a CSV result survives a trip to the what-if view. */}
      <div id="panel-manual" role="tabpanel" hidden={tab !== "manual"} className={tab === "manual" ? "anim-rise" : undefined}>
        <ManualWhatIf key={loaded.n} initial={loaded.reading} initialLabel={loaded.label} />
      </div>
      <div id="panel-csv" role="tabpanel" hidden={tab !== "csv"} className={tab === "csv" ? "anim-rise" : undefined}>
        <CsvUpload onOpen={openInWhatIf} />
      </div>
    </div>
  );
}

/** Distribution of every row's probability in 20 bins, with the decision line drawn on it. */
function Distribution({ rows, threshold }: { rows: BatchRow[]; threshold: number }) {
  const bins = Array.from({ length: 20 }, () => 0);
  for (const r of rows) bins[Math.min(19, Math.floor(r.result.probability * 20))]++;
  const max = Math.max(1, ...bins);
  return (
    <div>
      <div className="relative flex h-28 items-end gap-1" role="img"
        aria-label={`Probability distribution: ${bins.map((b, i) => `${i * 5}–${i * 5 + 5}%: ${b}`).join(", ")}`}>
        {bins.map((b, i) => (
          <div key={i} className="flex h-full flex-1 flex-col justify-end" title={`${i * 5}–${i * 5 + 5}% · ${b} machine${b === 1 ? "" : "s"}`}>
            <div className={cx("anim-grow-y rounded-t-[4px]", (i + 1) / 20 > threshold ? "bg-signal" : "bg-accent/70")}
              style={{ height: b ? `${Math.max(6, (b / max) * 100)}%` : "2px", opacity: b ? 1 : 0.25, ["--d" as string]: `${i * 25}ms` }} />
          </div>
        ))}
        <span aria-hidden className="absolute inset-y-0 w-px border-l border-dashed border-ink" style={{ left: `${threshold * 100}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted">
        <span>0%</span><span>line {(threshold * 100).toFixed(1)}%</span><span>100%</span>
      </div>
    </div>
  );
}

function CsvUpload({ onOpen }: { onOpen: (row: BatchRow) => void }) {
  const { user } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<BatchResponse | null>(null);
  const [filter, setFilter] = useState<"all" | "flagged" | "ok">("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"risk" | "line">("risk");

  const rows = useMemo(() => {
    if (!res) return [];
    const q = query.trim().toLowerCase();
    return res.results
      .filter((r) => filter === "all" || (filter === "flagged") === (r.result.prediction === 1))
      .filter((r) => !q || (r.product_id ?? "").toLowerCase().includes(q) || String(r.line) === q)
      .sort((a, b) => (sort === "risk" ? b.result.probability - a.result.probability : a.line - b.line));
  }, [res, filter, query, sort]);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    setRes(null);
    try {
      setRes(await api.predictBatch(file));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Upload failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files[0];
    if (f) void upload(f);
  }

  function exportResults() {
    if (!res) return;
    const rows = res.results.map((r) => [
      r.line, r.product_id ?? "", r.reading.type, r.reading.air_temperature_k, r.reading.process_temperature_k,
      r.reading.rotational_speed_rpm, r.reading.torque_nm, r.reading.tool_wear_min,
      r.result.probability.toFixed(6), r.result.prediction ? "inspect" : "ok", r.result.model_version,
    ].join(","));
    download(`faultlens_${res.filename.replace(/\.csv$/i, "")}_results.csv`,
      ["line,product_id,type,air_k,process_k,rpm,torque_nm,tool_wear_min,failure_probability,decision,model_version", ...rows].join("\n"));
  }

  const sample = [CSV_HEADER, "M14860,M,298.1,308.6,1551,42.8,0", "L47181,L,298.2,308.7,1408,46.3,3", "L51487,L,301.4,309.9,1259,63.9,20", "L47422,L,298.0,308.2,1348,58.8,202"].join("\n");

  return (
    <div className="space-y-4">
      <div className="cascade grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <Widget aria-labelledby="up-h">
          <h2 id="up-h" className="text-base font-semibold">Upload readings</h2>
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
            className={cx("mt-4 flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors duration-150", drag ? "border-accent bg-accent-soft" : "border-hairline")}
          >
            <FileUp aria-hidden size={32} strokeWidth={1.5} className={cx("transition-transform duration-300", drag ? "-translate-y-1 scale-110" : "text-muted")} />
            <p className="font-medium">Drop a CSV file here</p>
            <p className="text-xs text-muted">Up to 10,000 rows · one row per machine reading · scored in memory</p>
            <input ref={inputRef} type="file" accept=".csv,text/csv" className="sr-only" id="csv-file"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <Button onClick={() => inputRef.current?.click()} disabled={busy}><Upload aria-hidden size={16} /> {busy ? "Scoring…" : "Choose file"}</Button>
              <Button variant="light" onClick={() => void upload(new File([sample], "sample_readings.csv", { type: "text/csv" }))} disabled={busy}>Use sample file</Button>
            </div>
          </div>
          {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
        </Widget>

        <Widget aria-labelledby="fmt-h">
          <h2 id="fmt-h" className="text-base font-semibold">File format</h2>
          <p className="mt-1 text-sm text-muted">A header row with these columns (AI4I names or snake_case). Extra columns are ignored.</p>
          <dl className="mt-4 space-y-2 text-sm">
            {[["Product ID", "optional"], ["Type", "L, M or H"], ["Air temperature [K]", "295–305"], ["Process temperature [K]", "305–314"], ["Rotational speed [rpm]", "1,168–2,886"], ["Torque [Nm]", "3.8–76.6"], ["Tool wear [min]", "0–253"]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4"><dt className="font-mono text-[13px]">{k}</dt><dd className="text-muted">{v}</dd></div>
            ))}
          </dl>
          <Button variant="light" className="mt-5" onClick={() => download("faultlens_template.csv", `${CSV_HEADER}\n`)}><Download aria-hidden size={16} /> Download template</Button>
        </Widget>
      </div>

      {busy && <Skeleton className="h-72" />}

      {res && (
        <Widget className="anim-rise" aria-labelledby="res-h">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Label id="res-h">Results · {res.filename}</Label>
              <p className="mt-2 text-2xl font-semibold tracking-[-0.01em]">
                <span className="text-signal">{res.summary.flagged} of {res.summary.valid}</span> machines flagged for inspection
              </p>
            </div>
            <div className="flex gap-6 text-sm">
              {[["Rows read", res.summary.rows_read], ["Valid", res.summary.valid], ["Errors", res.summary.errors]].map(([k, v]) => (
                <div key={k as string}><p className="text-muted">{k}</p><CountingNumber value={v as number} digits={0} className="text-3xl" /></div>
              ))}
            </div>
          </div>

          {res.errors.length > 0 && (
            <div className="mt-5 rounded-lg bg-watch-soft p-4 text-sm text-watch">
              <p className="font-semibold">{res.errors.length} row{res.errors.length > 1 ? "s" : ""} not scored</p>
              <ul className="mt-2 space-y-1">{res.errors.slice(0, 8).map((e) => <li key={e.line}>Line {e.line}: {e.message}</li>)}</ul>
            </div>
          )}

          {res.results.length > 0 && (
            <div className="mt-6 rounded-xl bg-ground p-5">
              <Label className="mb-3">How the file&apos;s machines spread across risk</Label>
              <Distribution rows={res.results} threshold={res.results[0].result.threshold} />
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Show" className="inline-flex rounded-lg bg-hairline/70 p-1">
              {([["all", `All ${res.results.length}`], ["flagged", `Flagged ${res.summary.flagged}`], ["ok", `OK ${res.summary.valid - res.summary.flagged}`]] as const).map(([id, l]) => (
                <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
                  className={cx("min-h-9 rounded-lg px-3.5 text-xs font-medium transition-colors", filter === id ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink")}>{l}</button>
              ))}
            </div>
            <label className="relative min-w-0 flex-1 sm:max-w-64">
              <span className="sr-only">Search by product ID or line</span>
              <Search aria-hidden size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Product ID or line"
                className="h-10 w-full rounded-lg border border-hairline bg-panel pl-10 pr-4 text-sm outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted focus:border-accent focus:ring-4 focus:ring-accent/15" />
            </label>
            <button type="button" onClick={() => setSort(sort === "risk" ? "line" : "risk")}
              className="min-h-9 rounded-lg px-3 text-xs font-medium text-ink-2 hover:bg-ground">
              Sorted by {sort === "risk" ? "risk, highest first" : "file order"}
            </button>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead><tr className="text-xs text-muted">
                {["Line", "Product ID", "Type", "Air K", "Process K", "rpm", "Torque", "Wear", "Failure probability", "Result", ""].map((h) => <th key={h} scope="col" className="px-2 py-2 font-medium">{h}</th>)}
              </tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={11} className="px-2 py-8 text-center text-muted">No rows match.</td></tr>}
                {rows.slice(0, 500).map((r, i) => (
                  <tr key={r.line} className="anim-rise border-t border-hairline" style={{ ["--d" as string]: `${Math.min(i, 20) * 40}ms` }}>
                    <td className="px-2 py-2.5 font-mono text-muted">{r.line}</td>
                    <td className="px-2 py-2.5 font-medium">{r.product_id ?? "—"}</td>
                    <td className="px-2 py-2.5 font-mono">{r.reading.type}</td>
                    <td className="px-2 py-2.5 font-mono">{fmt(r.reading.air_temperature_k, 1)}</td>
                    <td className="px-2 py-2.5 font-mono">{fmt(r.reading.process_temperature_k, 1)}</td>
                    <td className="px-2 py-2.5 font-mono">{fmt(r.reading.rotational_speed_rpm)}</td>
                    <td className="px-2 py-2.5 font-mono">{fmt(r.reading.torque_nm, 1)}</td>
                    <td className="px-2 py-2.5 font-mono">{r.reading.tool_wear_min}</td>
                    <td className="w-56 px-2 py-2.5"><div className="flex items-center gap-3"><ProbabilityBar value={r.result.probability} threshold={r.result.threshold} className="flex-1" delay={Math.min(i, 20) * 50} /><span className={cx("w-14 text-right font-mono", r.result.prediction === 1 && "text-signal")}>{(r.result.probability * 100).toFixed(1)}%</span></div></td>
                    <td className="px-2 py-2.5"><StatusPill status={statusFor(r.result.probability, r.result.threshold)} /></td>
                    <td className="px-2 py-2.5 text-right">
                      <button type="button" onClick={() => onOpen(r)} aria-label={`Open line ${r.line} in the live what-if`}
                        className="inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-full bg-ground px-3 text-xs font-medium transition-colors hover:bg-hairline">
                        <SlidersHorizontal aria-hidden size={13} /> What-if
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted">{rows.length > 500 ? `Showing the first 500 of ${rows.length} matching rows; the export has all. ` : ""}Scored by {res.model_version}. {user ? "Saved to your history." : "Sign in to save results."}</p>
            <Button variant="light" onClick={exportResults}><Download aria-hidden size={16} /> Export results CSV</Button>
          </div>
        </Widget>
      )}
    </div>
  );
}
