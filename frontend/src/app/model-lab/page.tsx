"use client";

import { useState } from "react";

import { CountingNumber } from "@/components/DotMatrix";
import { Button, ErrorNote, Label, ModelTag, PageHeader, Skeleton, Widget, cx, fmt } from "@/components/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import type { ModelMetrics, TelemetryMetrics } from "@/lib/types";

const METRIC_NAMES: [string, string][] = [
  ["precision", "Precision"], ["recall", "Recall"], ["f1", "F1"], ["average_precision", "PR-AUC"], ["roc_auc", "ROC-AUC"], ["brier_calibrated", "Brier score"],
];

const FEATURE_NAMES: Record<string, string> = {
  "Torque [Nm]": "Torque", "Rotational speed [rpm]": "Rotational speed", "Air temperature [K]": "Air temperature",
  "Tool wear [min]": "Tool wear", "Process temperature [K]": "Process temperature", Type: "Product type",
};

function Bar({ value, max = 1, tone = "ink", delay = 0 }: { value: number; max?: number; tone?: "ink" | "signal" | "muted"; delay?: number }) {
  return (
    <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-hairline">
      <div className={cx("anim-grow-x h-full rounded-full", tone === "ink" ? "bg-ink" : tone === "signal" ? "bg-signal" : "bg-faint")}
        style={{ width: `${Math.max(1, (value / max) * 100)}%`, ["--d" as string]: `${delay}ms` }} />
    </div>
  );
}

export default function ModelLabPage() {
  const [tab, setTab] = useState<"ai4i" | "telemetry">("ai4i");
  const metrics = useApi(api.metrics);
  return (
    <div className="space-y-6">
      <PageHeader title="Model Lab" sub="How the trained models were chosen and how they did on data they never saw. Every number is read from the exported evaluation files."
        aside={<ModelTag version={metrics.data?.model_version} />} />
      <div role="tablist" aria-label="Model" className="grid grid-cols-2 gap-1 rounded-3xl bg-panel p-1 sm:inline-flex sm:rounded-full">
        {([["ai4i", "Machine snapshot model"], ["telemetry", "Telemetry 24 h model"]] as const).map(([id, label]) => (
          <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)}
            className={cx("min-h-10 rounded-full px-3 text-sm font-medium leading-tight transition-colors sm:px-5", tab === id ? "bg-ink text-on-ink" : "text-ink-2 hover:bg-ground")}>{label}</button>
        ))}
      </div>
      <div key={tab} className="anim-rise">{tab === "ai4i" ? <Ai4i state={metrics} /> : <Telemetry />}</div>
    </div>
  );
}

function Ai4i({ state }: { state: { data: ModelMetrics | null; error: string | null; loading: boolean; reload: () => void } }) {
  if (state.loading) return <Skeleton className="h-[600px]" />;
  if (state.error || !state.data) return <div className="space-y-3"><ErrorNote>{state.error}</ErrorNote><Button variant="light" onClick={state.reload}>Try again</Button></div>;
  const m = state.data;
  const [tn, fp, fn, tp] = m.confusion_matrix_tn_fp_fn_tp;
  const ci = { ...m.test_metrics_ci95 };
  const maxImp = Math.max(...m.permutation_importance.map((p) => p.importance_mean));
  const cv = [...m.cv_comparison].sort((a, b) => b.average_precision - a.average_precision);

  return (
    <div className="space-y-4">
      <Widget dark aria-labelledby="sum-h" className="p-8">
        <h2 id="sum-h" className="max-w-[34ch] text-2xl font-semibold leading-snug tracking-[-0.01em]">
          On {fmt(m.dataset.test_rows)} records it had never seen, the model caught <span className="text-white underline decoration-signal decoration-4 underline-offset-4">{tp} of {tp + fn} failures</span> with {fp} false alarms.
        </h2>
        <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
          {METRIC_NAMES.map(([k, name], i) => {
            const c = ci[k];
            if (!c) return null;
            const brier = k === "brier_calibrated";
            return (
              <div key={k} className="anim-rise" style={{ ["--d" as string]: `${i * 80}ms` }}>
                <Label dark>{name}</Label>
                <CountingNumber value={c.point} digits={brier ? 4 : 3} className="mt-2 text-[2rem] text-white" />
                <p className="mt-1 font-mono text-[11px] text-night-muted">95% CI {c.ci95_low.toFixed(brier ? 4 : 3)}–{c.ci95_high.toFixed(brier ? 4 : 3)}</p>
              </div>
            );
          })}
        </div>
        <p className="mt-8 max-w-[62ch] text-sm leading-relaxed text-night-muted">
          {m.model_name} · threshold {(m.threshold * 100).toFixed(1)}% · trained {m.trained_at_utc.slice(0, 10)}. {m.dataset.name}: {m.dataset.note}
        </p>
      </Widget>

      <div className="grid gap-4 lg:grid-cols-2">
        <Widget aria-labelledby="cm-h">
          <Label id="cm-h">Confusion matrix · held-out test</Label>
          <div className="mt-4 grid grid-cols-[6.5rem_1fr_1fr] gap-2 text-sm">
            <span />
            <span className="text-center text-xs text-muted">Predicted OK</span>
            <span className="text-center text-xs text-muted">Predicted failure</span>
            {[
              ["Actually OK", tn, "correct", "bg-ground", fp, "false alarms", "bg-watch-soft"],
              ["Actually failed", fn, "missed", "bg-signal-soft", tp, "caught", "bg-ink text-on-ink"],
            ].map(([row, a, al, ac, b, bl, bc], r) => (
              <div key={row as string} className="contents">
                <span className="self-center text-xs text-muted">{row}</span>
                {[[a, al, ac], [b, bl, bc]].map(([n, l, c], j) => (
                  <div key={j} className={cx("anim-pop rounded-3xl py-5 text-center", c as string)} style={{ ["--d" as string]: `${(r * 2 + j) * 120}ms` }}>
                    <CountingNumber value={n as number} digits={0} className="text-3xl" />
                    <p className="mt-1 text-xs opacity-70">{l}</p>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Widget>

        <Widget aria-labelledby="fm-h">
          <Label id="fm-h">Recall by failure mode</Label>
          <ul className="mt-4 space-y-4">
            {m.failure_mode_recall.filter((f) => f.test_rows_with_mode > 0).map((f, i) => (
              <li key={f.failure_mode}>
                <div className="mb-1.5 flex justify-between text-sm"><span>{f.failure_mode}</span><span className="font-mono">{f.caught}/{f.test_rows_with_mode}</span></div>
                <Bar value={f.recall ?? 0} tone={(f.recall ?? 0) >= 0.9 ? "ink" : (f.recall ?? 0) >= 0.5 ? "muted" : "signal"} delay={i * 90} />
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted">TWF tool-wear and RNF random failures are near-random in this synthetic dataset by design. Mode labels were used only for this analysis, never as inputs.</p>
        </Widget>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Widget aria-labelledby="cv-h">
          <Label id="cv-h">Candidate comparison · out-of-fold PR-AUC, 5-fold CV</Label>
          <ul className="mt-4 space-y-2.5">
            {cv.map((c, i) => (
              <li key={c.model} className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_3rem] items-center gap-3 text-sm">
                <span className={cx("truncate", i === 0 ? "font-semibold" : "text-ink-2")}>{c.model}</span>
                <Bar value={c.average_precision} tone={i === 0 ? "signal" : "ink"} delay={i * 50} />
                <span className="text-right font-mono">{c.average_precision.toFixed(3)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted">The test set was never used to choose the model or the threshold.</p>
        </Widget>
        <Widget aria-labelledby="imp-h">
          <Label id="imp-h">What drives predictions</Label>
          <ul className="mt-4 space-y-4">
            {m.permutation_importance.map((p, i) => (
              <li key={p.feature}>
                <div className="mb-1.5 flex justify-between text-sm"><span>{FEATURE_NAMES[p.feature] ?? p.feature}</span><span className="font-mono">{p.importance_mean.toFixed(3)}</span></div>
                <Bar value={p.importance_mean} max={maxImp} delay={i * 90} />
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted">Drop in test PR-AUC when an input is shuffled. Shows reliance, not causation.</p>
        </Widget>
      </div>

      <Widget aria-labelledby="ver-h">
        <Label id="ver-h">Version history · same test set</Label>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead><tr className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
              {["Version", "Model", "Caught", "False alarms", "Precision", "PR-AUC"].map((h) => <th key={h} scope="col" className="py-2 pr-3 font-medium">{h}</th>)}
            </tr></thead>
            <tbody>
              {m.history.map((h, i) => (
                <tr key={h.model_version} className={cx("anim-rise border-t border-hairline", i === m.history.length - 1 && "font-semibold")} style={{ ["--d" as string]: `${i * 90}ms` }}>
                  <td className="py-3 pr-3 font-mono">{h.model_version}</td>
                  <td className="py-3 pr-3">{h.model_name}</td>
                  <td className="py-3 pr-3 font-mono">{h.caught}/{h.failures}</td>
                  <td className="py-3 pr-3 font-mono">{h.false_alarms}</td>
                  <td className="py-3 pr-3 font-mono">{h.precision.toFixed(3)}</td>
                  <td className="py-3 pr-3 font-mono">{h.average_precision.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">The last two versions differ by one failure, well inside the 95% interval. The live version is used because its probabilities are calibrated.</p>
      </Widget>
    </div>
  );
}

function Telemetry() {
  const t = useApi<TelemetryMetrics>(api.telemetry);
  if (t.loading) return <Skeleton className="h-[500px]" />;
  if (t.error || !t.data) return <ErrorNote>{t.error ?? "Telemetry results are unavailable."}</ErrorNote>;
  const d = t.data;
  const [tn, fp, fn, tp] = d.test_confusion_matrix_tn_fp_fn_tp;
  const ci = d.test_metrics_ci95_machine_bootstrap;
  return (
    <div className="space-y-4">
      <Widget dark className="p-8" aria-labelledby="tel-h">
        <h2 id="tel-h" className="max-w-[36ch] text-2xl font-semibold leading-snug tracking-[-0.01em]">
          Over two months of unseen telemetry it warned within 24 hours before {Math.round(d.test_event_recall_24h * d.test_failure_events)} of {d.test_failure_events} failures.
        </h2>
        <p className="mt-4 max-w-[70ch] rounded-2xl bg-night-2 px-4 py-3 text-sm text-night-muted">
          <span className="font-semibold text-signal">Read as an upper bound.</span> {d.interpretation_note}
        </p>
        <div className="mt-8 grid grid-cols-2 gap-6 lg:grid-cols-4">
          {[["PR-AUC", d.test_metrics.average_precision, ci.average_precision], ["Precision", d.test_metrics.precision, ci.precision], ["Recall (rows)", d.test_metrics.recall, ci.recall]].map(([n, v, c], i) => (
            <div key={n as string} className="anim-rise" style={{ ["--d" as string]: `${i * 80}ms` }}>
              <Label dark>{n as string}</Label>
              <CountingNumber value={v as number} digits={3} className="mt-2 text-[2rem] text-white" />
              <p className="mt-1 font-mono text-[11px] text-night-muted">95% CI {(c as { ci95_low: number }).ci95_low.toFixed(3)}–{(c as { ci95_high: number }).ci95_high.toFixed(3)}</p>
            </div>
          ))}
          <div className="anim-rise" style={{ ["--d" as string]: "240ms" }}>
            <Label dark>False alerts / machine-week</Label>
            <CountingNumber value={d.test_false_alerts_per_machine_week} digits={2} className="mt-2 text-[2rem] text-white" />
            <p className="mt-1 font-mono text-[11px] text-night-muted">{fmt(fp)} of {fmt(tn + fp)} rows · {fn} missed · {fmt(tp)} caught</p>
          </div>
        </div>
        <p className="mt-8 max-w-[62ch] text-sm leading-relaxed text-night-muted">{d.model_version} · {d.model_name} · {d.task}</p>
      </Widget>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Widget aria-labelledby="abl-h">
          <Label id="abl-h">Why so high? Validation PR-AUC by input group</Label>
          <ul className="mt-4 space-y-3">
            {d.validation_feature_group_ablation.map((g, i) => (
              <li key={g.feature_group} className="grid grid-cols-[9.5rem_1fr_3.5rem] items-center gap-3 text-sm">
                <span>{g.feature_group}</span><Bar value={g.validation_average_precision} delay={i * 80} /><span className="text-right font-mono">{g.validation_average_precision.toFixed(3)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted">No single group explains the result; the error log carries the most signal, as the synthetic generator intended.</p>
        </Widget>
        <Widget aria-labelledby="comp-h">
          <Label id="comp-h">Failures alerted by component</Label>
          <ul className="mt-4 space-y-3">
            {d.event_recall_by_component.map((c, i) => (
              <li key={c.failure} className="grid grid-cols-[4rem_1fr_3.5rem] items-center gap-3 text-sm">
                <span className="font-mono">{c.failure}</span><Bar value={c.event_recall} delay={i * 80} /><span className="text-right font-mono">{c.alerted}/{c.events}</span>
              </li>
            ))}
          </ul>
        </Widget>
      </div>
    </div>
  );
}
