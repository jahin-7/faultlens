"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { ApiError } from "./api";
import type { User } from "./types";

export interface AsyncState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/** Runs an API call on mount and exposes loading, data and a readable error. */
export function useApi<T>(fn: () => Promise<T>, deps: unknown[] = []): AsyncState<T> {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null, error: null, loading: true,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    fn()
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((e: unknown) => alive && setState({
        data: null, error: e instanceof ApiError ? e.message : "Something went wrong.", loading: false,
      }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);

  const reload = useCallback(() => {
    setState((s) => ({ ...s, error: null, loading: true }));
    setTick((t) => t + 1);
  }, []);
  return { ...state, reload };
}

export interface AuthState {
  user: User | null;
  ready: boolean;
  setUser: (u: User | null) => void;
}

export const AuthContext = createContext<AuthState>({ user: null, ready: false, setUser: () => {} });

export function useAuth() {
  return useContext(AuthContext);
}

/** True for the shared demo account, the only one that sees the sample fleet and alerts. */
export function useIsDemo() {
  return useContext(AuthContext).user?.demo === true;
}
