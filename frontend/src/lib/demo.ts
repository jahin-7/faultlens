// Simulated sample fleet. Every machine, reading, timestamp and alert here is demo data and must
// be labelled as such in the UI. Predictions for these readings come from the real model at runtime.
import type { MachineReading } from "./types";

export interface DemoMachine {
  id: string;
  line: string;
  name: string;
  reading: MachineReading;
  /** 24 simulated readings, oldest first, ending at the current reading. */
  history: { torque: number[]; wear: number[]; airK: number[]; processK: number[] };
}

function series(end: number, start: number, wobble: number, seed: number, digits = 1): number[] {
  const out: number[] = [];
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const noise = i === 23 ? 0 : Math.sin(seed * 7.1 + i * 1.9) * wobble;
    out.push(Number((start + (end - start) * t + noise).toFixed(digits)));
  }
  return out;
}

function machine(id: string, line: string, name: string, r: MachineReading, seed: number): DemoMachine {
  return {
    id, line, name, reading: r,
    history: {
      torque: series(r.torque_nm, r.torque_nm * 0.82, 1.6, seed),
      wear: series(r.tool_wear_min, Math.max(0, r.tool_wear_min - 69), 0, seed, 0),
      airK: series(r.air_temperature_k, r.air_temperature_k - 0.8, 0.25, seed + 1),
      processK: series(r.process_temperature_k, r.process_temperature_k - 0.6, 0.2, seed + 2),
    },
  };
}

export const DEMO_MACHINES: DemoMachine[] = [
  machine("MCH-001", "Line A", "CNC mill · brackets", { type: "L", air_temperature_k: 298.4, process_temperature_k: 308.9, rotational_speed_rpm: 1550, torque_nm: 38.0, tool_wear_min: 31 }, 1),
  machine("MCH-002", "Line A", "CNC mill · housings", { type: "M", air_temperature_k: 299.0, process_temperature_k: 309.4, rotational_speed_rpm: 1480, torque_nm: 42.0, tool_wear_min: 92 }, 2),
  machine("MCH-003", "Line B", "CNC mill · precision shafts", { type: "H", air_temperature_k: 300.2, process_temperature_k: 310.4, rotational_speed_rpm: 1610, torque_nm: 36.0, tool_wear_min: 48 }, 3),
  machine("MCH-004", "Line B", "CNC mill · brackets", { type: "L", air_temperature_k: 301.2, process_temperature_k: 310.0, rotational_speed_rpm: 1395, torque_nm: 55.0, tool_wear_min: 176 }, 4),
  machine("MCH-005", "Line C", "CNC mill · housings", { type: "M", air_temperature_k: 300.5, process_temperature_k: 310.5, rotational_speed_rpm: 1450, torque_nm: 46.0, tool_wear_min: 225 }, 5),
  machine("MCH-006", "Line C", "CNC mill · hardened steel", { type: "L", air_temperature_k: 301.0, process_temperature_k: 310.8, rotational_speed_rpm: 1280, torque_nm: 72.0, tool_wear_min: 150 }, 6),
];

export type AlertSeverity = "Critical" | "High" | "Moderate" | "Low";

export interface DemoAlert {
  id: string;
  machineId: string;
  severity: AlertSeverity;
  condition: string;
  detail: string;
  time: string;
}

export const DEMO_ALERTS: DemoAlert[] = [
  { id: "A-108", machineId: "MCH-006", severity: "Critical", condition: "Overstrain risk", detail: "72 Nm at 1,280 rpm on a tool with 150 min of wear — strain at 98% of the type L limit.", time: "08:42" },
  { id: "A-107", machineId: "MCH-005", severity: "High", condition: "Tool near end of life", detail: "Tool wear reached 225 min, inside the 200–240 min replacement window.", time: "08:10" },
  { id: "A-106", machineId: "MCH-004", severity: "High", condition: "Narrow cooling margin", detail: "Process runs 8.8 K above air at 1,395 rpm, close to the heat-dissipation limit.", time: "07:15" },
  { id: "A-105", machineId: "MCH-006", severity: "Moderate", condition: "Torque trending up", detail: "Torque rose from 59 to 72 Nm over the last 24 readings.", time: "06:02" },
  { id: "A-104", machineId: "MCH-004", severity: "Moderate", condition: "Rising tool wear", detail: "Wear passed 170 min; plan a tool change this shift.", time: "05:58" },
  { id: "A-103", machineId: "MCH-002", severity: "Low", condition: "Routine tool check due", detail: "Scheduled inspection due within the next shift.", time: "03:20" },
  { id: "A-102", machineId: "MCH-003", severity: "Low", condition: "Warm workshop air", detail: "Air temperature 300.2 K, above the shift average; no action needed.", time: "02:45" },
  { id: "A-101", machineId: "MCH-001", severity: "Low", condition: "Fresh tool fitted", detail: "Tool wear reset; readings normal.", time: "01:12" },
];

export interface ExampleMachine {
  id: string;
  label: string;
  tag: string;
  story: string;
  /** One short line for compact cards. */
  short: string;
  /** The reading that makes this example what it is. */
  focus: "air_temperature_k" | "process_temperature_k" | "rotational_speed_rpm" | "torque_nm" | "tool_wear_min";
  reading: MachineReading;
}

/** Illustrative CNC-shop machines to help users enter realistic readings. */
export const EXAMPLE_MACHINES: ExampleMachine[] = [
  { id: "normal", label: "CNC mill · normal job", tag: "Baseline",
    story: "A CNC milling machine cutting standard steel parts mid-shift, with its tool about half used.",
    short: "Standard steel parts, tool half used.", focus: "tool_wear_min",
    reading: { type: "M", air_temperature_k: 300, process_temperature_k: 310, rotational_speed_rpm: 1500, torque_nm: 40, tool_wear_min: 100 } },
  { id: "wear", label: "CNC mill · worn end mill", tag: "Tool wear",
    story: "The same mill, but its end mill has been cutting for 225 min and is due for a change.",
    short: "End mill at 225 min, due for a change.", focus: "tool_wear_min",
    reading: { type: "L", air_temperature_k: 300.5, process_temperature_k: 310.5, rotational_speed_rpm: 1450, torque_nm: 46, tool_wear_min: 225 } },
  { id: "torque", label: "Hardened-steel cut", tag: "Overstrain",
    story: "A mill pushing through hardened steel: heavy load at a slow spindle speed on a part-worn tool.",
    short: "Heavy load at a slow spindle speed.", focus: "torque_nm",
    reading: { type: "L", air_temperature_k: 301, process_temperature_k: 310.8, rotational_speed_rpm: 1280, torque_nm: 72, tool_wear_min: 150 } },
  { id: "temp", label: "Hot workshop bay", tag: "Heat",
    story: "A mill in a hot, poorly ventilated bay in summer, running a slow job with little cooling margin.",
    short: "Summer heat, little cooling margin.", focus: "air_temperature_k",
    reading: { type: "M", air_temperature_k: 303.5, process_temperature_k: 311.6, rotational_speed_rpm: 1330, torque_nm: 52, tool_wear_min: 90 } },
];

export const FIELD_EXAMPLES: Record<string, string> = {
  air_temperature_k: "e.g. 300 K ≈ 27 °C, a normal workshop · 304 K ≈ 31 °C, a hot summer bay",
  process_temperature_k: "e.g. 310 K at the cutting point of a CNC mill on a normal job",
  rotational_speed_rpm: "e.g. 1,500 rpm milling a steel part · 2,800 rpm for a light finishing pass",
  torque_nm: "e.g. 40 Nm for a normal cut · 70 Nm when cutting hardened steel",
  tool_wear_min: "e.g. 0 min: a brand-new end mill · 200+ min: due for replacement",
};

export const TYPE_EXAMPLES = "e.g. L: basic brackets · M: standard machined parts · H: precision components";
