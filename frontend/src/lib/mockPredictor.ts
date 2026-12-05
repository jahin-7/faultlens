// Simulated risk index for the Simulator page. Illustrative demo rules only: this is NOT
// the trained model and must never be labelled as a probability. Every weight lives here.
import type { MachineReading, ProductType } from "./types";

export type SimLevel = "Low" | "Moderate" | "High" | "Critical";

export interface SimCondition {
  label: string;
  reason: string;
  severity: "watch" | "danger";
}

export interface SimAssessment {
  riskIndex: number;
  riskLevel: SimLevel;
  headline: string;
  contributingConditions: SimCondition[];
  suggestedActions: string[];
  derived: { temperatureDifferenceK: number; powerW: number; strainRatio: number };
  isSimulation: true;
}

// Overstrain limits per product type (min·Nm), from the AI4I dataset description.
export const STRAIN_LIMIT: Record<ProductType, number> = { L: 11000, M: 12000, H: 13000 };

const RULES = {
  wearThresholdMin: 150, // wear above this adds up to 30 points
  wearMaxPoints: 30,
  strainStart: 0.7, // strain/limit ratio where points start
  strainMaxPoints: 30,
  powerBandW: [3500, 9000] as const, // outside this band adds up to 25 points
  powerMaxPoints: 25,
  heatGapK: 8.6, // gap below this at low speed adds 38 points
  heatSpeedRpm: 1380,
  heatPoints: 38,
  narrowGapK: 9.2, // otherwise a gap below this adds 8 points
  narrowGapPoints: 8,
  interactionPoints: 8, // two or more conditions together
};

const HEADLINES: Record<SimLevel, string> = {
  Low: "Operating within normal demo ranges",
  Moderate: "Worth a closer look on the next round",
  High: "Schedule an inspection soon",
  Critical: "Inspect before the next run",
};

export function levelFor(index: number): SimLevel {
  if (index >= 75) return "Critical";
  if (index >= 50) return "High";
  if (index >= 25) return "Moderate";
  return "Low";
}

export function assess(r: MachineReading): SimAssessment {
  const diff = r.process_temperature_k - r.air_temperature_k;
  const power = (r.torque_nm * r.rotational_speed_rpm * 2 * Math.PI) / 60;
  const ratio = (r.tool_wear_min * r.torque_nm) / STRAIN_LIMIT[r.type];
  let score = (r.tool_wear_min / 253) * 8 + (Math.abs(r.torque_nm - 40) / 40) * 6;
  const conditions: SimCondition[] = [];
  const actions: string[] = [];

  if (r.tool_wear_min > RULES.wearThresholdMin) {
    score += Math.min(RULES.wearMaxPoints, ((r.tool_wear_min - RULES.wearThresholdMin) / 103) * RULES.wearMaxPoints);
    conditions.push({ label: "High tool wear", reason: `${r.tool_wear_min} min, past the ${RULES.wearThresholdMin} min demo threshold`, severity: "watch" });
    actions.push("Inspect the cutting tool and plan a replacement.");
  }
  if (ratio > RULES.strainStart) {
    score += Math.min(RULES.strainMaxPoints, ((ratio - RULES.strainStart) / 0.4) * RULES.strainMaxPoints);
    conditions.push({ label: "Overstrain risk", reason: `${Math.round(ratio * 100)}% of the type ${r.type} strain limit`, severity: ratio > 1 ? "danger" : "watch" });
    actions.push("Reduce load or change the tool before continuing at this torque.");
  }
  const [lo, hi] = RULES.powerBandW;
  if (power < lo || power > hi) {
    const gap = power < lo ? lo - power : power - hi;
    score += Math.min(RULES.powerMaxPoints, (gap / 1000) * RULES.powerMaxPoints);
    conditions.push({ label: "Power out of band", reason: `${(power / 1000).toFixed(1)} kW, outside 3.5-9 kW`, severity: "watch" });
    actions.push("Check the drive and spindle for abnormal load.");
  }
  if (diff < RULES.heatGapK && r.rotational_speed_rpm < RULES.heatSpeedRpm) {
    score += RULES.heatPoints;
    conditions.push({ label: "Poor heat dissipation", reason: `${diff.toFixed(1)} K difference at ${r.rotational_speed_rpm} rpm`, severity: "danger" });
    actions.push("Check coolant flow and ventilation around the process.");
  } else if (diff < RULES.narrowGapK) {
    score += RULES.narrowGapPoints;
    conditions.push({ label: "Narrow temperature margin", reason: `${diff.toFixed(1)} K between process and air`, severity: "watch" });
  }
  if (conditions.length >= 2) score += RULES.interactionPoints;

  const riskIndex = Math.max(0, Math.min(100, Math.round(score)));
  const riskLevel = levelFor(riskIndex);
  if (actions.length === 0) actions.push("No action needed; continue routine monitoring.");
  return {
    riskIndex,
    riskLevel,
    headline: HEADLINES[riskLevel],
    contributingConditions: conditions,
    suggestedActions: actions,
    derived: { temperatureDifferenceK: diff, powerW: power, strainRatio: ratio },
    isSimulation: true,
  };
}
