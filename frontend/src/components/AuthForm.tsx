"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/hooks";

import { Button, ErrorNote, Widget } from "./ui";

export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const router = useRouter();
  const { setUser } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signup = mode === "signup";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = signup ? await api.signup(name, email, password) : await api.login(email, password);
      setUser(user);
      router.push("/analyze");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const field = "h-12 w-full rounded-lg border border-hairline bg-panel px-4 text-[0.9375rem] outline-none transition-[border-color,box-shadow] duration-150 focus:border-accent focus:ring-4 focus:ring-accent/15";
  return (
    <div className="mx-auto max-w-md py-6">
      <Widget className="p-8">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">{signup ? "Create a FaultLens account" : "Sign in to FaultLens"}</h1>
        <p className="mt-1 text-sm text-muted">Your checks and uploads are saved to your history. Demo accounts live in a local database.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {signup && (
            <div>
              <label htmlFor="name" className="mb-1.5 block text-sm font-medium">Name</label>
              <input id="name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </div>
          )}
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium">Password</label>
            <input id="password" type="password" required minLength={signup ? 8 : undefined} autoComplete={signup ? "new-password" : "current-password"}
              value={password} onChange={(e) => setPassword(e.target.value)} className={field} aria-describedby={signup ? "pw-hint" : undefined} />
            {signup && <p id="pw-hint" className="mt-1.5 text-xs text-muted">At least 8 characters.</p>}
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "One moment…" : signup ? "Create account" : "Sign in"}</Button>
        </form>
        <p className="mt-5 text-sm text-muted">
          {signup ? "Already have an account? " : "New here? "}
          <Link href={signup ? "/signin" : "/signup"} className="font-medium text-ink underline underline-offset-2">{signup ? "Sign in" : "Create an account"}</Link>
        </p>
      </Widget>
    </div>
  );
}
