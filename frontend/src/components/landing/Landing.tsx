"use client";

import { ArrowRight, FlaskConical, History, LayoutDashboard, ScanSearch, Server, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";

import { DemoButton } from "@/components/AuthForm";
import { DotField } from "@/components/DotField";
import { ProbabilityBar } from "@/components/bars";
import { CountingNumber, Num, RiskGauge } from "@/components/Gauge";
import { Logo } from "@/components/Logo";
import { ButtonLink, Label, StatusPill, Widget, cx, statusFor } from "@/components/ui";
import { useAuth } from "@/lib/hooks";

// Every figure below is copied from ml/artifacts/ai4i/metadata.json (faultlens-0.3.0, held-out test).
const THRESHOLD = 0.4823;
const SAMPLE = [
  { id: "MCH-006", name: "CNC mill, hardened steel", p: 0.968 },
  { id: "MCH-005", name: "CNC mill, worn end mill", p: 0.039 },
  { id: "MCH-004", name: "CNC mill, aluminium", p: 0.004 },
];
const HEADLINE = "See which machine will fail before it does.";

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** True once the element has scrolled into view. */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** A number that counts up when it first scrolls into view (zero until then, same width). */
function CountWhenSeen({ value, digits = 0, className, prefix }: { value: number; digits?: number; className?: string; prefix?: ReactNode }) {
  // Commas for 1,000 and up, so the count never changes format on its way.
  const [ref, seen] = useSeen<HTMLSpanElement>();
  return (
    <span ref={ref}>
      {prefix}
      {seen ? <CountingNumber value={value} digits={digits} className={className} group /> : <Num value={(0).toFixed(digits)} className={className} />}
    </span>
  );
}

/**
 * The hero's live sample: cycles through three machines so the gauge visibly sweeps between
 * them (pauses on hover, click a row to pick one) and tilts toward the pointer.
 */
function HeroCard() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const m = SAMPLE.at(active) ?? SAMPLE[0];
  const status = statusFor(m.p, THRESHOLD);

  useEffect(() => {
    if (paused || reducedMotion()) return;
    const t = setTimeout(() => setActive((i) => (i + 1) % SAMPLE.length), 3600);
    return () => clearTimeout(t);
  }, [active, paused]);

  function tilt(e: PointerEvent<HTMLDivElement>) {
    const el = card.current;
    if (!el || reducedMotion() || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(1100px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg)`;
    el.style.boxShadow = `${(-x * 24).toFixed(0)}px ${(18 - y * 14).toFixed(0)}px 40px -18px rgb(15 23 42 / 0.25)`;
  }
  function untilt() {
    setPaused(false);
    if (card.current) { card.current.style.transform = ""; card.current.style.boxShadow = ""; }
  }

  return (
    <div className="float anim-rise" style={{ ["--d" as string]: "350ms" }}>
      <div ref={card} className="tilt" onPointerMove={tilt} onPointerEnter={() => setPaused(true)} onPointerLeave={untilt}>
        <Widget aria-label="Sample of the FaultLens dashboard">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Label>Live sample · {active + 1} of {SAMPLE.length}</Label>
              <p key={m.id} className="anim-rise mt-0.5 truncate font-medium">{m.id} · {m.name}</p>
            </div>
            <span key={status}><StatusPill status={status} /></span>
          </div>
          <div className="relative mx-auto mt-8 grid w-fit place-items-center">
            <RiskGauge value={m.p} threshold={THRESHOLD} size={250} label={`Sample machine ${m.id}: ${(m.p * 100).toFixed(1)}% failure probability`} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <CountingNumber value={m.p * 100} redAbove={THRESHOLD * 100} className="text-[2.75rem]" />
              <Label className="mt-1">% failure probability</Label>
            </div>
          </div>
          <ul className="mt-2 divide-y divide-hairline border-t border-hairline">
            {SAMPLE.map((x, i) => (
              <li key={x.id}>
                <button type="button" onClick={() => setActive(i)} aria-pressed={i === active}
                  className={cx("group grid w-full grid-cols-[4.75rem_1fr_3.5rem] items-center gap-3 rounded-md px-2 py-2.5 text-left text-sm transition-colors duration-300",
                    i === active ? "bg-accent-soft" : "hover:bg-ground")}>
                  <span className={cx("font-medium transition-colors", i === active && "text-accent-ink")}>{x.id}</span>
                  <ProbabilityBar value={x.p} threshold={THRESHOLD} delay={500 + i * 90} />
                  <span className={cx("text-right tabular-nums", statusFor(x.p, THRESHOLD) === "inspect" && "text-signal")}>{(x.p * 100).toFixed(1)}%</span>
                </button>
              </li>
            ))}
          </ul>
        </Widget>
      </div>
    </div>
  );
}
const METRICS = [
  { name: "Precision", value: 0.915, ci: "0.830 to 0.979", note: "of alerts were real failures" },
  { name: "Recall", value: 0.843, ci: "0.725 to 0.941", note: "of failures were caught" },
  { name: "PR-AUC", value: 0.903, ci: "0.829 to 0.966", note: "ranking quality on the rare class" },
];
const STEPS = [
  { title: "Six readings", body: "Product type, air and process temperature, rotational speed, torque, tool wear." },
  { title: "Physics features", body: "Power, the air-to-process temperature gap, and tool wear × torque." },
  { title: "Calibrated ensemble", body: "Random Forest and gradient boosting vote; Platt scaling makes the score a probability." },
  { title: "A decision", body: `Inspect when the probability passes ${(THRESHOLD * 100).toFixed(1)}%, the line chosen to favour catching failures.` },
];
const PAGES = [
  { Icon: LayoutDashboard, name: "Overview", body: "Which machine needs you now, ranked by risk." },
  { Icon: ScanSearch, name: "Analyze data", body: "Score one machine live or a CSV of thousands." },
  { Icon: FlaskConical, name: "Model Lab", body: "Every test metric with its confidence interval." },
  { Icon: Server, name: "Machines", body: "Readings, physics checks and history per machine." },
  { Icon: SlidersHorizontal, name: "Simulator", body: "See how each reading moves risk, by simple rules." },
  { Icon: History, name: "History", body: "Your saved checks and uploads." },
];

function Nav() {
  const { user, ready } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={cx("sticky top-0 z-30 border-b bg-panel/85 backdrop-blur-md transition-[box-shadow,border-color] duration-300",
      scrolled ? "border-hairline shadow-[0_8px_24px_-16px_rgb(15_23_42/0.25)]" : "border-transparent")}>
      <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between px-5 sm:px-8">
        <Link href="/" aria-label="FaultLens home"><Logo /></Link>
        <nav aria-label="Page" className="hidden items-center gap-7 text-sm text-ink-2 md:flex">
          <a href="#how" className="transition-colors hover:text-ink">How it works</a>
          <a href="#results" className="transition-colors hover:text-ink">Results</a>
          <a href="#data" className="transition-colors hover:text-ink">Data</a>
        </nav>
        {/* Fixed width so the buttons don't shift when the session check finishes */}
        <div className="flex min-w-[190px] items-center justify-end gap-2">
          {ready && user ? (
            <ButtonLink href="/overview">Open dashboard <ArrowRight aria-hidden size={16} /></ButtonLink>
          ) : (
            <>
              <Link href="/signin" className="rounded-lg px-3 py-2 text-sm font-medium text-ink-2 transition-colors hover:bg-ground hover:text-ink">Sign in</Link>
              <ButtonLink href="/signup">Get started</ButtonLink>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function Landing() {
  const { user, ready } = useAuth();
  return (
    <div className="min-h-dvh">
      <Nav />

      <main>
        {/* Hero: the claim, the way in, and a live slice of the dashboard */}
        <section className="relative">
          <DotField />
          <div className="relative mx-auto grid max-w-[1180px] items-center gap-12 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
            <div>
              <h1 className="text-balance text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.035em] sm:text-[3.5rem]" aria-label={HEADLINE}>
                {HEADLINE.split(" ").map((w, i) => (
                  <span key={i} aria-hidden className="word" style={{ ["--d" as string]: `${i * 70}ms` }}>{w}&nbsp;</span>
                ))}
              </h1>
              <p className="anim-rise mt-5 max-w-[34rem] text-lg leading-relaxed text-muted" style={{ ["--d" as string]: "450ms" }}>
                FaultLens turns six operating readings into a calibrated failure probability, so maintenance staff know which machine to inspect first.
              </p>
              <div className="anim-rise mt-8 flex flex-wrap items-start gap-3" style={{ ["--d" as string]: "600ms" }}>
                {ready && user ? (
                  <ButtonLink href="/overview">Open the dashboard <ArrowRight aria-hidden size={16} /></ButtonLink>
                ) : (
                  <>
                    <ButtonLink href="/signup">Create an account <ArrowRight aria-hidden size={16} /></ButtonLink>
                    <div className="flex flex-col gap-2"><DemoButton /></div>
                  </>
                )}
              </div>
              <p className="anim-rise mt-8 text-sm text-muted" style={{ ["--d" as string]: "750ms" }}>
                <span className="font-semibold text-ink">43 of 51</span> failures caught on 1,500 records the model had never seen.
              </p>
            </div>
            <HeroCard />
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-20 border-y border-hairline bg-panel">
          <div className="mx-auto max-w-[1180px] px-5 py-20 sm:px-8">
            <h2 className="sr text-[1.875rem] font-semibold tracking-[-0.02em]">How a reading becomes a decision</h2>
            <p className="sr mt-2 max-w-[40rem] text-muted">The same pipeline scores a machine you type in, a CSV you upload, and the sample fleet.</p>
            <div aria-hidden className="mt-10 h-0.5 overflow-hidden rounded-full bg-hairline"><div className="sr-draw h-full bg-accent" /></div>
            <ol className="sr-group mt-4 grid gap-px overflow-hidden rounded-xl border border-hairline bg-hairline md:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative bg-panel p-6">
                  <span className="text-sm font-semibold tabular-nums text-accent-ink">{i + 1}</span>
                  <p className="mt-3 font-semibold">{s.title}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Results */}
        <section id="results" className="mx-auto max-w-[1180px] scroll-mt-20 px-5 py-20 sm:px-8">
          <h2 className="sr text-[1.875rem] font-semibold tracking-[-0.02em]">Tested on 1,500 records it had never seen</h2>
          <p className="sr mt-2 max-w-[44rem] text-muted">
            The test set was split off before training and used once. With only 51 failures in it, each result carries a 95% confidence interval.
          </p>
          <div className="sr-group mt-10 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <Widget aria-label="Confusion matrix">
              <Label>What happened to the 1,500 test records</Label>
              <div className="sr-pop mt-4 grid grid-cols-[auto_1fr_1fr] gap-2 text-center text-sm">
                <span />
                <span className="pb-1 text-xs text-muted">Predicted OK</span>
                <span className="pb-1 text-xs text-muted">Predicted failure</span>
                <span className="self-center pr-2 text-left text-xs text-muted">Actually OK</span>
                <div className="rounded-lg bg-ground p-4"><CountWhenSeen value={1445} className="text-2xl" /><p className="text-xs text-muted">left alone</p></div>
                <div className="rounded-lg bg-watch-soft p-4"><CountWhenSeen value={4} className="text-2xl text-watch" /><p className="text-xs text-muted">false alarms</p></div>
                <span className="self-center pr-2 text-left text-xs text-muted">Actually failed</span>
                <div className="rounded-lg bg-signal-soft p-4"><CountWhenSeen value={8} className="text-2xl text-signal" /><p className="text-xs text-muted">missed</p></div>
                <div className="rounded-lg bg-accent p-4 text-on-accent"><CountWhenSeen value={43} className="text-2xl" /><p className="text-xs opacity-90">caught</p></div>
              </div>
              <p className="mt-4 text-sm text-muted">7 of the 8 misses are tool-wear or random failures, which the dataset makes unpredictable from a single reading.</p>
            </Widget>
            <Widget aria-label="Test metrics">
              <ul className="divide-y divide-hairline">
                {METRICS.map((m) => (
                  <li key={m.name} className="flex items-baseline justify-between gap-4 py-4 first:pt-0 last:pb-0">
                    <div>
                      <p className="font-medium">{m.name}</p>
                      <p className="text-sm text-muted">{m.note}</p>
                    </div>
                    <div className="text-right">
                      <CountWhenSeen value={m.value} digits={3} className="text-[1.75rem]" />
                      <p className="text-xs text-muted">95% CI {m.ci}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Widget>
          </div>
        </section>

        {/* Inside the dashboard */}
        <section className="border-y border-hairline bg-panel">
          <div className="mx-auto max-w-[1180px] px-5 py-20 sm:px-8">
            <h2 className="sr text-[1.875rem] font-semibold tracking-[-0.02em]">Inside the dashboard</h2>
            <ul className="sr-group mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
              {PAGES.map(({ Icon, name, body }) => (
                <li key={name} className="group flex gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-ink transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-rotate-6 group-hover:scale-110"><Icon aria-hidden size={18} /></span>
                  <div>
                    <p className="font-medium">{name}</p>
                    <p className="mt-0.5 text-sm text-muted">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* The data, plainly */}
        <section id="data" className="mx-auto max-w-[1180px] scroll-mt-20 px-5 py-20 sm:px-8">
          <div className="sr-group grid gap-8 lg:grid-cols-[1fr_1.4fr]">
            <h2 className="text-[1.875rem] font-semibold tracking-[-0.02em]">The data</h2>
            <div className="space-y-4 text-muted">
              <p>
                The model is trained on the <a href="https://archive.ics.uci.edu/dataset/601/ai4i" target="_blank" rel="noreferrer" className="font-medium text-accent-ink hover:underline">UCI AI4I 2020 dataset</a>: 10,000 milling-machine records, 339 of them failures.
              </p>
              <p>
                A second model, trained on Microsoft&apos;s Azure Predictive Maintenance telemetry, predicts failures 24 hours ahead; its results are in Model Lab.
              </p>
            </div>
          </div>
        </section>

        {/* Final call */}
        <section className="mx-auto max-w-[1180px] px-5 pb-20 sm:px-8">
          <Widget className="sr flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <p className="text-xl font-semibold tracking-[-0.01em]">Check a machine of your own.</p>
              <p className="mt-1 text-muted">Enter six readings and get a probability in under a second.</p>
            </div>
            <div className="flex flex-wrap items-start gap-3">
              {ready && user ? (
                <ButtonLink href="/analyze">Analyze a machine <ArrowRight aria-hidden size={16} /></ButtonLink>
              ) : (
                <>
                  <ButtonLink href="/signup">Create an account</ButtonLink>
                  <div className="flex flex-col gap-2"><DemoButton /></div>
                </>
              )}
            </div>
          </Widget>
        </section>
      </main>

      <footer className="border-t border-hairline">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-muted sm:px-8">
          <span>FaultLens · university project, 2026</span>
          <span>Dataset: Matzka, S. (2020), UCI ML Repository, DOI 10.24432/C5HS5C</span>
        </div>
      </footer>
    </div>
  );
}
