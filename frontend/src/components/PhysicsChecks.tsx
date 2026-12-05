import { STRAIN_LIMIT } from "@/lib/mockPredictor";
import type { MachineReading } from "@/lib/types";

import { cx, fmt } from "./ui";

/** Derived quantities compared with the limits that define failures in the AI4I dataset. */
export function PhysicsChecks({ reading, dark = false }: { reading: MachineReading; dark?: boolean }) {
  const diff = reading.process_temperature_k - reading.air_temperature_k;
  const power = (reading.torque_nm * reading.rotational_speed_rpm * 2 * Math.PI) / 60;
  const limit = STRAIN_LIMIT[reading.type];
  const strain = reading.tool_wear_min * reading.torque_nm;
  const heatBad = diff < 8.6 && reading.rotational_speed_rpm < 1380;
  const powerBad = power < 3500 || power > 9000;
  const strainBad = strain > limit;

  const checks = [
    { name: "Cooling margin", value: `${diff.toFixed(1)} K`, bad: heatBad, fill: Math.min(1, diff / 12),
      rule: heatBad ? "Below 8.6 K at under 1,380 rpm — the heat-dissipation failure condition." : "Fails only below 8.6 K at under 1,380 rpm." },
    { name: "Power", value: `${(power / 1000).toFixed(2)} kW`, bad: powerBad, fill: Math.min(1, power / 11000),
      rule: powerBad ? "Outside 3.5–9 kW — the power failure condition." : "Safe band 3.5–9 kW." },
    { name: "Tool strain", value: `${fmt(Math.round(strain))} min·Nm`, bad: strainBad, fill: Math.min(1, strain / limit),
      rule: `${Math.round((strain / limit) * 100)}% of the ${fmt(limit)} min·Nm limit for type ${reading.type}${strainBad ? " — the overstrain failure condition." : "."}` },
  ];

  return (
    <ul className="space-y-4">
      {checks.map((c, i) => (
        <li key={c.name} className="anim-rise" style={{ ["--d" as string]: `${i * 90}ms` }}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 font-medium">
              <span aria-hidden className={cx("size-2 rounded-full", c.bad ? "anim-pulse bg-signal" : dark ? "bg-accent" : "bg-accent")} />
              {c.name}
            </span>
            <span className={cx("font-mono", c.bad && "text-signal")}>{c.value}</span>
          </div>
          <div aria-hidden className={cx("mt-2 h-1.5 overflow-hidden rounded-full", dark ? "bg-hairline" : "bg-hairline")}>
            <div className={cx("anim-grow-x h-full rounded-full", c.bad ? "bg-signal" : dark ? "bg-accent" : "bg-accent")} style={{ width: `${c.fill * 100}%`, ["--d" as string]: `${150 + i * 90}ms` }} />
          </div>
          <p className={cx("mt-1.5 text-xs", dark ? "text-muted" : "text-muted")}>{c.rule}</p>
        </li>
      ))}
    </ul>
  );
}
