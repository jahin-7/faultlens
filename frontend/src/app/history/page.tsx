"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ButtonLink, ErrorNote, Label, PageHeader, Skeleton, StatusPill, Widget, statusFor } from "@/components/ui";
import { api } from "@/lib/api";
import { useApi, useAuth } from "@/lib/hooks";
import type { HistoryItem } from "@/lib/types";

function when(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function Signed() {
  const history = useApi(api.history);
  const [removed, setRemoved] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const items = (history.data ?? []).filter((h) => !removed.includes(h.id));

  async function remove(item: HistoryItem) {
    setError(null);
    try {
      await api.deleteHistory(item.id);
      setRemoved((r) => [...r, item.id]);
    } catch {
      setError("Couldn't delete that entry. Try again.");
    }
  }

  if (history.loading) return <Skeleton className="h-80" />;
  if (history.error) return <ErrorNote>{history.error}</ErrorNote>;
  if (items.length === 0) {
    return (
      <Widget className="flex flex-col items-start gap-4 p-8">
        <p className="text-lg font-semibold">Nothing saved yet</p>
        <p className="max-w-[60ch] text-sm text-muted">Every machine you check in Analyze data while signed in is saved here, with the model version that scored it.</p>
        <ButtonLink href="/analyze">Check a machine</ButtonLink>
      </Widget>
    );
  }
  return (
    <Widget className="p-2 sm:p-3" aria-label="Saved predictions">
      {error && <div className="p-3"><ErrorNote>{error}</ErrorNote></div>}
      <ul>
        {items.map((h, i) => {
          const s = h.summary;
          const manual = h.kind === "manual";
          return (
            <li key={h.id} className="anim-rise flex flex-wrap items-center gap-4 rounded-3xl p-4 hover:bg-ground" style={{ ["--d" as string]: `${i * 50}ms` }}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{h.label}</p>
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">{manual ? "One machine" : "CSV upload"} · {when(h.created_at)} · {String(s.model_version)}</p>
              </div>
              {manual ? (
                <div className="flex items-center gap-3">
                  <span className="font-mono">{((s.probability as number) * 100).toFixed(1)}%</span>
                  <StatusPill status={statusFor(s.probability as number, 0.4823)} />
                </div>
              ) : (
                <span className="text-sm"><span className="font-semibold text-signal">{String(s.flagged)}</span> of {String(s.valid)} flagged{Number(s.errors) > 0 ? ` · ${String(s.errors)} errors` : ""}</span>
              )}
              <button type="button" aria-label={`Delete ${h.label}`} onClick={() => void remove(h)}
                className="grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-panel hover:text-signal">
                <Trash2 aria-hidden size={16} />
              </button>
            </li>
          );
        })}
      </ul>
    </Widget>
  );
}

export default function HistoryPage() {
  const { user, ready } = useAuth();
  return (
    <div className="space-y-6">
      <PageHeader title="History" sub="Your saved predictions, stored in the local demo database." />
      {!ready ? <Skeleton className="h-60" /> : user ? <Signed /> : (
        <Widget className="flex flex-col items-start gap-4 p-8">
          <Label>Signed out</Label>
          <p className="text-lg font-semibold">Sign in to keep a history of your checks.</p>
          <div className="flex flex-wrap gap-2"><ButtonLink href="/signin">Sign in</ButtonLink><ButtonLink href="/signup" variant="light">Create account</ButtonLink></div>
          <p className="text-xs text-muted">You can still <Link href="/analyze" className="underline underline-offset-2">check machines</Link> without an account; results just won&apos;t be saved.</p>
        </Widget>
      )}
    </div>
  );
}
