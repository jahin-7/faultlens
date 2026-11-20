"use client";

import { useCallback } from "react";

import { api } from "./api";
import { DEMO_MACHINES, type DemoMachine } from "./demo";
import { useApi } from "./hooks";
import type { Prediction } from "./types";

export interface ScoredMachine extends DemoMachine {
  prediction: Prediction;
}

/** Scores the simulated demo fleet with the real model (without saving to history), riskiest first. */
export function useFleet() {
  const load = useCallback(async () => {
    const scored = await Promise.all(
      DEMO_MACHINES.map(async (m) => ({ ...m, prediction: await api.predict(m.reading, { save: false }) })),
    );
    return scored.sort((a, b) => b.prediction.probability - a.prediction.probability);
  }, []);
  return useApi<ScoredMachine[]>(load);
}
