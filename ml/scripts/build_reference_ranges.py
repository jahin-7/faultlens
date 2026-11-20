"""Builds ml/artifacts/ai4i/reference_ranges.json from the official AI4I 2020 CSV.

The frontend uses these numbers to explain what a typical reading looks like.
Usage (from the repo root):
    backend/.venv/bin/python ml/scripts/build_reference_ranges.py ml/data/ai4i2020.csv
"""
import json
import sys
from pathlib import Path

import pandas as pd

FIELDS = {
    "air_temperature_k": "Air temperature [K]",
    "process_temperature_k": "Process temperature [K]",
    "rotational_speed_rpm": "Rotational speed [rpm]",
    "torque_nm": "Torque [Nm]",
    "tool_wear_min": "Tool wear [min]",
}
TARGET = "Machine failure"
SOURCE_URL = "https://archive.ics.uci.edu/dataset/601/ai4i+2020+predictive+maintenance+dataset"

# Paraphrased from the dataset's official UCI description (checked 2026-11-20).
FAILURE_MODES = [
    {"code": "TWF", "name": "Tool wear failure",
     "rule": "The tool is replaced or fails at a randomly chosen wear time between 200 and 240 min."},
    {"code": "HDF", "name": "Heat dissipation failure",
     "rule": "Process minus air temperature below 8.6 K while rotational speed is below 1,380 rpm."},
    {"code": "PWF", "name": "Power failure",
     "rule": "Power (torque x rotational speed in rad/s) below 3,500 W or above 9,000 W."},
    {"code": "OSF", "name": "Overstrain failure",
     "rule": "Tool wear x torque above 11,000 min·Nm for type L, 12,000 for M, 13,000 for H."},
    {"code": "RNF", "name": "Random failure",
     "rule": "A 0.1% chance of failure regardless of the readings."},
]
GENERATION_NOTES = {
    "type": "Product quality variant: L (low), M (medium) or H (high).",
    "air_temperature_k": "Random walk normalized to a standard deviation of 2 K around 300 K.",
    "process_temperature_k": "Air temperature plus 10 K, with its own random walk (standard deviation 1 K).",
    "rotational_speed_rpm": "Derived from a power of 2,860 W with normally distributed noise.",
    "torque_nm": "Normally distributed around 40 Nm with a standard deviation of 10 Nm, never negative.",
    "tool_wear_min": "Each process adds 5 / 3 / 2 min of wear for H / M / L; a new tool starts at 0.",
}


def describe(series: pd.Series) -> dict:
    q = series.quantile([0.05, 0.25, 0.5, 0.75, 0.95])
    return {
        "min": round(float(series.min()), 2),
        "p05": round(float(q[0.05]), 2),
        "p25": round(float(q[0.25]), 2),
        "median": round(float(q[0.5]), 2),
        "p75": round(float(q[0.75]), 2),
        "p95": round(float(q[0.95]), 2),
        "max": round(float(series.max()), 2),
    }


def main(csv_path: str) -> None:
    df = pd.read_csv(csv_path, encoding="utf-8-sig")
    out = {
        "source": "UCI AI4I 2020 Predictive Maintenance Dataset (ai4i2020.csv), all 10,000 rows",
        "source_url": SOURCE_URL,
        "failure_modes": FAILURE_MODES,
        "generation_notes": GENERATION_NOTES,
        "fields": {},
        "derived": {},
        "type_share": {t: round(float(v), 4) for t, v in df["Type"].value_counts(normalize=True).items()},
    }
    ok, failed = df[df[TARGET] == 0], df[df[TARGET] == 1]
    for field, column in FIELDS.items():
        out["fields"][field] = {
            "all": describe(df[column]),
            "no_failure": describe(ok[column]),
            "failure": describe(failed[column]),
        }
    derived = pd.DataFrame({
        "temperature_difference_k": df[FIELDS["process_temperature_k"]] - df[FIELDS["air_temperature_k"]],
        "power_w": df[FIELDS["torque_nm"]] * df[FIELDS["rotational_speed_rpm"]] * 2 * 3.141592653589793 / 60,
        "strain_min_nm": df[FIELDS["tool_wear_min"]] * df[FIELDS["torque_nm"]],
    })
    for name in derived.columns:
        out["derived"][name] = describe(derived[name])
    target = Path(__file__).resolve().parents[1] / "artifacts" / "ai4i" / "reference_ranges.json"
    target.write_text(json.dumps(out, indent=2))
    print("Wrote", target)


if __name__ == "__main__":
    main(sys.argv[1])
