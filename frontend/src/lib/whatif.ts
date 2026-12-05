// Model-based what-ifs from /predict/sweep curves. These describe how the trained model's output
// responds to one reading at a time; they are not causal maintenance advice.
import type { MachineReading, ProductType, SweepPoint, SweepResponse } from "./types";

export const NUMERIC_FIELDS = [
  { key: "air_temperature_k", label: "Air temperature", unit: "K", min: 295, max: 305, step: 0.1, digits: 1 },
  { key: "process_temperature_k", label: "Process temperature", unit: "K", min: 305, max: 314, step: 0.1, digits: 1 },
  { key: "rotational_speed_rpm", label: "Rotational speed", unit: "rpm", min: 1168, max: 2886, step: 1, digits: 0 },
  { key: "torque_nm", label: "Torque", unit: "Nm", min: 3.8, max: 76.6, step: 0.1, digits: 1 },
  { key: "tool_wear_min", label: "Tool wear", unit: "min", min: 0, max: 253, step: 1, digits: 0 },
] as const;

export type NumericField = (typeof NUMERIC_FIELDS)[number]["key"];

export interface Fix {
  field: NumericField | "type";
  label: string;
  from: number | ProductType;
  to: number | ProductType;
  unit: string;
  probability: number;
  /** Size of the change as a share of the field's range (0-1); 0.5 for a product-type change. */
  effort: number;
}

function round(v: number, digits: number) {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/**
 * The smallest single change per reading that brings the probability under the threshold,
 * cheapest first. Empty when the machine is already under the line.
 */
export function fixesFor(reading: MachineReading, sweep: SweepResponse): Fix[] {
  const { threshold } = sweep;
  if (sweep.base.probability < threshold) return [];
  const fixes: Fix[] = [];

  for (const f of NUMERIC_FIELDS) {
    const current = reading[f.key];
    const safe = (sweep.sweeps[f.key] as SweepPoint[]).filter((p) => p.probability < threshold);
    if (safe.length === 0) continue;
    const best = safe.reduce((a, b) => (Math.abs(b.value - current) < Math.abs(a.value - current) ? b : a));
    fixes.push({
      field: f.key, label: f.label, unit: f.unit, from: current, to: round(best.value, f.digits),
      probability: best.probability, effort: Math.abs(best.value - current) / (f.max - f.min),
    });
  }

  const typeFix = sweep.sweeps.type.filter((p) => p.value !== reading.type && p.probability < threshold)
    .sort((a, b) => a.probability - b.probability)[0];
  if (typeFix) {
    fixes.push({ field: "type", label: "Product type", unit: "", from: reading.type, to: typeFix.value,
      probability: typeFix.probability, effort: 0.5 });
  }

  return fixes.sort((a, b) => a.effort - b.effort);
}

/** Probability at the sweep point nearest to `value`. */
export function probabilityAt(points: SweepPoint[], value: number) {
  return points.reduce((a, b) => (Math.abs(b.value - value) < Math.abs(a.value - value) ? b : a)).probability;
}
