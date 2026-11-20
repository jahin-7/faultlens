import { describe, expect, it } from "vitest";

import type { MachineReading, SweepResponse } from "./types";
import { fixesFor, probabilityAt } from "./whatif";

const reading: MachineReading = {
  type: "L", air_temperature_k: 301, process_temperature_k: 310.8, rotational_speed_rpm: 1280, torque_nm: 72, tool_wear_min: 150,
};

function curve(values: number[], probs: number[]) {
  return values.map((value, i) => ({ value, probability: probs[i] }));
}

function sweep(baseProbability: number): SweepResponse {
  const flat = (lo: number, hi: number, p: number) => curve([lo, (lo + hi) / 2, hi], [p, p, p]);
  return {
    base: { prediction: 1, probability: baseProbability, threshold: 0.48, risk_level: "critical", model_version: "t", mode: "trained_model",
      derived: { temperature_difference_k: 9.8, power_w: 9650, strain_min_nm: 10800 } },
    threshold: 0.48,
    model_version: "t",
    sweeps: {
      air_temperature_k: flat(295, 305, 0.9),
      process_temperature_k: flat(305, 314, 0.9),
      rotational_speed_rpm: curve([1168, 1500, 2886], [0.95, 0.3, 0.6]),
      torque_nm: curve([3.8, 40, 60, 76.6], [0.02, 0.05, 0.3, 0.99]),
      tool_wear_min: curve([0, 126, 253], [0.2, 0.9, 0.99]),
      type: [{ value: "L", probability: 0.96 }, { value: "M", probability: 0.9 }, { value: "H", probability: 0.4 }],
    },
  };
}

describe("what-if fixes", () => {
  it("returns nothing when already under the line", () => {
    expect(fixesFor(reading, sweep(0.2))).toEqual([]);
  });

  it("finds the nearest safe value per reading, cheapest first", () => {
    const fixes = fixesFor(reading, sweep(0.97));
    // rpm 1280→1500 is 13% of its range; torque 72→60 is 16% of its range.
    expect(fixes.map((f) => f.field)).toEqual(["rotational_speed_rpm", "torque_nm", "type", "tool_wear_min"]);
    expect(fixes[0]).toMatchObject({ to: 1500, probability: 0.3 });
    expect(fixes[1]).toMatchObject({ to: 60, probability: 0.3 });
    expect(fixes.find((f) => f.field === "type")).toMatchObject({ to: "H" });
    expect(fixes.some((f) => f.field === "air_temperature_k")).toBe(false);
  });

  it("reads the probability nearest a value", () => {
    expect(probabilityAt(curve([0, 10, 20], [0.1, 0.5, 0.9]), 12)).toBe(0.5);
  });
});
