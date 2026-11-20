"use client";

import { useEffect, useState, type ReactNode } from "react";

import { api } from "@/lib/api";
import { AuthContext } from "@/lib/hooks";
import type { User } from "@/lib/types";

export function Providers({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api.me().then(setUser).catch(() => setUser(null)).finally(() => setReady(true));
  }, []);

  return <AuthContext.Provider value={{ user, ready, setUser }}>{children}</AuthContext.Provider>;
}
