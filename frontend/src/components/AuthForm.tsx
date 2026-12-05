"use client";

import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/hooks";

import { DotField } from "./DotField";
import { CountingNumber, RiskGauge } from "./Gauge";
import { Logo } from "./Logo";
import { Button, ErrorNote } from "./ui";

/** Where to go after signing in: the page that sent you here, or the Overview. */
function nextPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/overview";
}

/** Signs into the shared local demo account; used on the auth pages and the landing page. */
export function DemoButton({ className, label = "Use demo account" }: { className?: string; label?: string }) {
  const router = useRouter();
  const { setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button variant="light" className={className} disabled={busy} onClick={async () => {
        setBusy(true);
        setError(null);
        try {
          setUser(await api.demo());
          router.push(nextPath());
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Couldn't reach the server. Is the backend running?");
          setBusy(false);
        }
      }}>
        {busy ? <><Loader2 aria-hidden size={16} className="animate-spin" /> Signing in…</> : label}
      </Button>
      {error && <div key={error} className="shake"><ErrorNote>{error}</ErrorNote></div>}
    </>
  );
}

const FIELD = "h-11 w-full rounded-lg border border-hairline bg-panel px-3.5 text-[0.9375rem] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/15";

export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const router = useRouter();
  const { user, ready, setUser } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signup = mode === "signup";

  // Already signed in: skip the form.
  useEffect(() => {
    if (ready && user) router.replace(nextPath());
  }, [ready, user, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const signedIn = signup ? await api.signup(name, email, password) : await api.login(email, password);
      setUser(signedIn);
      router.push(nextPath());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't reach the server. Is the backend running?");
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,560px)]">
      {/* Left: what you get, in the product's own numbers */}
      <aside className="relative hidden overflow-hidden border-r border-hairline bg-panel lg:flex lg:flex-col lg:justify-between lg:p-12">
        <DotField />
        <Link href="/" className="relative w-fit"><Logo /></Link>
        <div className="cascade relative max-w-[30rem]">
          <p className="text-[2rem] font-semibold leading-tight tracking-[-0.02em]">
            {signup ? "Score your own machines and keep every check." : "Pick up where you left off."}
          </p>
          <p className="mt-3 text-muted">
            The model behind FaultLens caught 43 of 51 failures on 1,500 records it had never seen, with 4 false alarms.
          </p>
          <dl className="mt-8 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-hairline bg-hairline">
            {([[0.915, "precision"], [0.843, "recall"], [0.903, "PR-AUC"]] as const).map(([v, l]) => (
              <div key={l} className="bg-panel p-4">
                <dt className="text-xs text-muted">{l}</dt>
                <dd className="mt-1"><CountingNumber value={v} digits={3} className="text-2xl" /></dd>
              </div>
            ))}
          </dl>
          <div className="float mt-10 flex items-center gap-5 rounded-xl border border-hairline bg-panel p-5 shadow-[0_12px_32px_-20px_rgb(15_23_42/0.3)]">
            <div className="relative grid place-items-center">
              <RiskGauge value={0.968} threshold={0.4823} size={132} label="Sample machine at 96.8% failure probability" />
              <CountingNumber value={96.8} redAbove={48.23} className="absolute text-xl" />
            </div>
            <div>
              <p className="font-medium">MCH-006 needs inspection</p>
              <p className="mt-1 text-sm text-muted">The sample machine your dashboard opens on: 72 Nm at 1,280 rpm, past the 48.2% line.</p>
            </div>
          </div>
        </div>
        <p className="relative text-xs text-muted">Trained on the UCI AI4I 2020 dataset. Accounts are stored only on this computer.</p>
      </aside>

      {/* Right: the form */}
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-ink">
            <ArrowLeft aria-hidden size={16} /> Home
          </Link>
          <Link href="/" className="lg:hidden"><Logo /></Link>
        </div>
        <div className="anim-rise mx-auto my-auto w-full max-w-[380px] py-10">
          <h1 className="text-[1.75rem] font-semibold tracking-[-0.02em]">{signup ? "Create your account" : "Sign in"}</h1>
          <p className="mt-1.5 text-sm text-muted">
            {signup ? "Already have one? " : "New to FaultLens? "}
            <Link href={signup ? "/signin" : "/signup"} className="font-medium text-accent-ink hover:underline">{signup ? "Sign in" : "Create an account"}</Link>
          </p>

          <form onSubmit={submit} className="cascade mt-7 space-y-4">
            {signup && (
              <div>
                <label htmlFor="name" className="mb-1.5 block text-sm font-medium">Name</label>
                <input id="name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
              </div>
            )}
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
              <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} placeholder="you@example.com" />
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium">Password</label>
              <div className="relative">
                <input id="password" type={show ? "text" : "password"} required minLength={signup ? 8 : undefined}
                  autoComplete={signup ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)}
                  className={`${FIELD} pr-11`} aria-describedby={signup ? "pw-hint" : undefined} />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted transition-colors hover:text-ink">
                  <span key={String(show)} className="anim-pop grid">{show ? <EyeOff aria-hidden size={17} /> : <Eye aria-hidden size={17} />}</span>
                </button>
              </div>
              {signup && <p id="pw-hint" className="mt-1.5 text-xs text-muted">At least 8 characters.</p>}
            </div>
            {error && <div key={error} className="shake"><ErrorNote>{error}</ErrorNote></div>}
            <Button type="submit" disabled={busy} className="w-full">{busy ? <><Loader2 aria-hidden size={16} className="animate-spin" /> One moment…</> : signup ? "Create account" : "Sign in"}</Button>
          </form>

          <div className="my-6 flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-hairline" /> or <span className="h-px flex-1 bg-hairline" />
          </div>
          <div className="space-y-3">
            <DemoButton className="w-full" />
            <p className="text-center text-xs text-muted">Signs into a shared demo account on this computer. No password needed.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
