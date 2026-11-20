import { describe, expect, it } from "vitest";

import { assess, levelFor } from "./mockPredictor";
import type { MachineReading } from "./types";

const normal: MachineReading = {
  type: "M", air_temperature_k: 300, process_temperature_k: 310,
  rotational_speed_rpm: 1500, torque_nm: 40, tool_wear_min: 100,
};

describe("simulated risk index", () => {
  it("scores a normal reading as Low with no conditions", () => {
    const a = assess(normal);
    expect(a.riskLevel).toBe("Low");
    expect(a.contributingConditions).toHaveLength(0);
    expect(a.isSimulation).toBe(true);
  });

  it("flags heat dissipation when the gap is small at low speed", () => {
    const a = assess({ ...normal, air_temperature_k: 303.5, process_temperature_k: 311.6, rotational_speed_rpm: 1330 });
    expect(a.contributingConditions.map((c) => c.label)).toContain("Poor heat dissipation");
    expect(a.riskIndex).toBeGreaterThanOrEqual(25);
  });

  it("is deterministic and clamped to 0-100", () => {
    const extreme = { ...normal, type: "L" as const, torque_nm: 76.6, tool_wear_min: 253, rotational_speed_rpm: 2886 };
    expect(assess(extreme).riskIndex).toBe(100);
    expect(assess(extreme)).toEqual(assess(extreme));
  });

  it("maps index bands to levels", () => {
    expect([0, 24, 25, 49, 50, 74, 75, 100].map(levelFor)).toEqual(
      ["Low", "Low", "Moderate", "Moderate", "High", "High", "Critical", "Critical"],
    );
  });
});
