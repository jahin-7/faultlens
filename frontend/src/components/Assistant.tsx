"use client";

import { ArrowUp, FileText, MessageCircle, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { api, ApiError } from "@/lib/api";
import type { ChatMessage } from "@/lib/types";

import { cx } from "./ui";

const PAGE_NAMES: Record<string, string> = {
  "/": "Overview", "/machines": "Machines", "/analyze": "Analyze data", "/simulator": "Simulator",
  "/alerts": "Alerts", "/model-lab": "Model Lab", "/history": "History",
};

const SUGGESTIONS: Record<string, string[]> = {
  Overview: ["Which machine should I inspect first, and why?", "What does the 48.2% line mean?"],
  Machines: ["What makes a machine risky in this data?", "How is tool strain calculated?"],
  "Analyze data": ["Score a type L machine at 72 Nm, 1,280 rpm, 150 min wear, 301 K air, 310.8 K process", "What CSV format do I need?"],
  Simulator: ["How is the simulated index different from the model?", "Why does a small temperature gap matter?"],
  Alerts: ["Are these alerts from real machines?", "What should I do about overstrain?"],
  "Model Lab": ["Is 84% recall good?", "Why is the telemetry model so accurate?"],
  History: ["What gets saved to my history?"],
};

interface Turn extends ChatMessage {
  sources?: string[];
  usedModel?: boolean;
}

export function Assistant() {
  const pathname = usePathname();
  const page = PAGE_NAMES[Object.keys(PAGE_NAMES).filter((p) => p === "/" ? pathname === "/" : pathname.startsWith(p)).pop() ?? "/"] ?? "Overview";
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // Scroll only the message log, never the page behind the panel.
    const log = logRef.current;
    if (open && log) log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
  }, [turns, busy, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function ask(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next: Turn[] = [...turns, { role: "user", content }];
    setTurns(next);
    setDraft("");
    setBusy(true);
    setError(null);
    try {
      const reply = await api.chat(next.map(({ role, content }) => ({ role, content })), page);
      const body = reply.reply.split("\n").filter((l) => !l.toLowerCase().startsWith("source:")).join("\n").trim();
      setTurns([...next, { role: "assistant", content: body, sources: reply.sources, usedModel: reply.used_model }]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The assistant couldn't answer. Try again.");
      setTurns(turns);
      setDraft(content);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void ask(draft);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="assistant-panel"
        aria-label={open ? "Close assistant" : "Ask FaultLens"}
        className="fixed bottom-4 right-4 z-40 inline-flex size-13 items-center justify-center gap-2 rounded-full bg-accent sm:bottom-5 sm:right-5 sm:w-auto sm:px-5 text-sm font-medium text-on-accent shadow-[0_10px_30px_rgba(0,0,0,0.25)] transition-transform duration-150 active:scale-[0.97]"
      >
        {open ? <X aria-hidden size={18} /> : <MessageCircle aria-hidden size={18} strokeWidth={1.75} />}
        <span className="hidden sm:inline">{open ? "Close" : "Ask FaultLens"}</span>
      </button>

      <section
        id="assistant-panel"
        aria-label="Ask FaultLens assistant"
        className={cx(
          "fixed bottom-20 right-3 z-40 flex h-[min(620px,calc(100dvh-7rem))] w-[min(400px,calc(100vw-1.5rem))] sm:bottom-22 sm:right-5 origin-bottom-right flex-col overflow-hidden rounded-[var(--radius-widget)] bg-panel shadow-[0_24px_60px_rgba(0,0,0,0.22)] transition-[opacity,transform,visibility] duration-200 ease-out",
          open ? "visible scale-100 opacity-100" : "invisible pointer-events-none translate-y-3 scale-[0.96] opacity-0",
        )}
      >
        <header className="flex items-center gap-3 border-b border-hairline px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[0.9375rem] font-semibold">Ask FaultLens</h2>
            <p className="text-xs text-muted">Answers from the model&apos;s verified files</p>
          </div>
        </header>

        <div ref={logRef} className="flex-1 space-y-3 overflow-y-auto px-5 py-4" aria-live="polite">
          {turns.length === 0 && (
            <p className="text-sm leading-relaxed text-ink-2">
              Ask about a machine, the readings, or how the model was tested. I only answer from FaultLens&apos;s own results, and I&apos;ll say when I don&apos;t know.
            </p>
          )}
          {turns.map((t, i) => (
            <div key={i} className={cx("flex flex-col", t.role === "user" ? "items-end" : "items-start")}>
              <div
                className={cx(
                  "max-w-[88%] whitespace-pre-wrap rounded-xl px-4 py-2.5 text-sm leading-relaxed",
                  t.role === "user" ? "rounded-br-lg bg-accent text-on-accent" : "rounded-bl-lg bg-ground text-ink",
                )}
              >
                {t.content}
              </div>
              {t.role === "assistant" && (t.sources?.length || t.usedModel) && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
                  <FileText aria-hidden size={12} />
                  {[...(t.usedModel ? ["trained model prediction"] : []), ...(t.sources ?? [])].filter((v, j, a) => a.indexOf(v) === j).join(" · ")}
                </p>
              )}
            </div>
          ))}
          {busy && (
            <div className="flex gap-1.5 px-1 py-2" aria-label="Assistant is thinking">
              {[0, 1, 2].map((i) => (
                <span key={i} className="size-2 animate-pulse rounded-full bg-faint" style={{ animationDelay: `${i * 150}ms` }} />
              ))}
            </div>
          )}
          {error && <p role="alert" className="rounded-lg bg-signal-soft px-4 py-3 text-sm text-signal">{error}</p>}
        </div>

        {turns.length === 0 && (
          <div className="flex flex-wrap gap-2 px-5 pb-2">
            {(SUGGESTIONS[page] ?? SUGGESTIONS.Overview).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void ask(q)}
                className="min-h-9 rounded-lg bg-ground px-3 py-1.5 text-left text-[13px] text-ink-2 transition-colors hover:bg-hairline"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-hairline px-4 py-3">
          <label htmlFor="assistant-input" className="sr-only">Ask a question</label>
          <textarea
            id="assistant-input"
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void ask(draft);
              }
            }}
            placeholder="Ask about a machine or the model…"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-lg border border-hairline bg-panel px-4 py-2.5 text-sm outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted focus:border-accent focus:ring-4 focus:ring-accent/15"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            aria-label="Send"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition-opacity disabled:opacity-30"
          >
            <ArrowUp aria-hidden size={18} />
          </button>
        </form>
      </section>
    </>
  );
}
