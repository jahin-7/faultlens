"""Loads the exported FaultLens pipeline and turns readings into predictions.

Only the artifact at the configured path is ever loaded; user uploads are parsed as CSV
data and never unpickled.
"""
import csv
import json
import math
import sys
from functools import lru_cache
from pathlib import Path
from typing import List

import joblib
import pandas as pd

from .config import load_settings
from .schemas import DerivedQuantities, MachineReading, Prediction

# API field name -> column name the pipeline was trained on.
FEATURE_COLUMNS = {
    "type": "Type",
    "air_temperature_k": "Air temperature [K]",
    "process_temperature_k": "Process temperature [K]",
    "rotational_speed_rpm": "Rotational speed [rpm]",
    "torque_nm": "Torque [Nm]",
    "tool_wear_min": "Tool wear [min]",
}
LEAKAGE_COLUMNS = {"Machine failure", "TWF", "HDF", "PWF", "OSF", "RNF"}
CRITICAL_PROBABILITY = 0.90
LOW_PROBABILITY = 0.10


class FaultLensModel:
    def __init__(self, artifact_dir: Path):
        self.artifact_dir = artifact_dir
        self.metadata = json.loads((artifact_dir / "metadata.json").read_text())
        features = self.metadata["features"]
        if list(features) != list(FEATURE_COLUMNS.values()):
            raise RuntimeError(f"Unexpected feature list in metadata.json: {features}")
        if LEAKAGE_COLUMNS & set(features):
            raise RuntimeError("Target or failure-mode columns found in the model's features.")
        # The pipeline references faultlens_features by import path, so its folder must be importable.
        if str(artifact_dir) not in sys.path:
            sys.path.insert(0, str(artifact_dir))
        self.pipeline = joblib.load(artifact_dir / "faultlens_model.joblib")
        self.threshold = float(self.metadata["decision_threshold"])
        self.version = self.metadata["model_version"]

    def _frame(self, readings: List[MachineReading]) -> pd.DataFrame:
        rows = [{FEATURE_COLUMNS[k]: getattr(r, k) for k in FEATURE_COLUMNS} for r in readings]
        return pd.DataFrame(rows, columns=list(FEATURE_COLUMNS.values()))

    def risk_level(self, probability: float) -> str:
        # Bands for display only; the decision itself is probability >= threshold.
        if probability >= CRITICAL_PROBABILITY:
            return "critical"
        if probability >= self.threshold:
            return "high"
        if probability >= LOW_PROBABILITY:
            return "moderate"
        return "low"

    def predict(self, readings: List[MachineReading]) -> List[Prediction]:
        if not readings:
            return []
        probabilities = self.pipeline.predict_proba(self._frame(readings))[:, 1]
        results = []
        for reading, p in zip(readings, probabilities):
            p = float(p)
            if not math.isfinite(p) or not 0.0 <= p <= 1.0:
                raise RuntimeError(f"Model returned an invalid probability: {p}")
            results.append(Prediction(
                prediction=int(p >= self.threshold),
                probability=round(p, 6),
                threshold=self.threshold,
                risk_level=self.risk_level(p),
                derived=DerivedQuantities(
                    temperature_difference_k=round(reading.process_temperature_k - reading.air_temperature_k, 3),
                    power_w=round(reading.torque_nm * reading.rotational_speed_rpm * 2 * math.pi / 60, 1),
                    strain_min_nm=round(reading.tool_wear_min * reading.torque_nm, 1),
                ),
                model_version=self.version,
            ))
        return results

    def reference(self) -> dict:
        return json.loads((self.artifact_dir / "reference_ranges.json").read_text())

    def telemetry(self) -> dict:
        d = self.artifact_dir.parent / "telemetry"
        if not (d / "metadata.json").exists():
            return {"available": False}
        meta = json.loads((d / "metadata.json").read_text())
        keys = ["model_version", "model_name", "task", "dataset", "dataset_note", "rows", "split",
                "decision_threshold", "test_metrics", "test_metrics_ci95_machine_bootstrap",
                "test_confusion_matrix_tn_fp_fn_tp", "test_event_recall_24h", "test_failure_events",
                "test_false_alerts_per_machine_week", "validation_feature_group_ablation",
                "interpretation_note", "trained_at_utc"]
        return _json_safe({"available": True,
                           **{k: meta.get(k) for k in keys},
                           "event_recall_by_component": _read_csv(d / "event_recall_by_component_test.csv",
                                                                  ["failure", "events", "alerted", "event_recall"])})

    def metrics(self) -> dict:
        """Verified evaluation numbers, read only from the exported artifacts."""
        d = self.artifact_dir
        evaluation = json.loads((d / "evaluation.json").read_text())
        history = []
        for path in sorted((d / "history").glob("v*_metadata.json")):
            meta = json.loads(path.read_text())
            history.append(_history_entry(meta))
        history.append(_history_entry(self.metadata))
        return _json_safe({
            "model_version": self.version,
            "model_name": self.metadata["model_name"],
            "trained_at_utc": self.metadata["trained_at_utc"],
            "threshold": self.threshold,
            "dataset": {
                "name": self.metadata["dataset"],
                "source": self.metadata["dataset_source"],
                "doi": self.metadata["dataset_doi"],
                "note": self.metadata["dataset_note"],
                "positive_rate": self.metadata["positive_rate_full_dataset"],
                "development_rows": self.metadata["development_rows"],
                "test_rows": self.metadata["test_rows"],
            },
            "test_metrics": self.metadata["test_metrics"],
            "test_metrics_ci95": self.metadata["test_metrics_ci95"],
            "confusion_matrix_tn_fp_fn_tp": self.metadata["test_confusion_matrix_tn_fp_fn_tp"],
            "calibration": self.metadata["calibration"],
            "failure_mode_recall": evaluation["failure_mode_recall_test"],
            "cv_comparison": _read_csv(d / "model_comparison_cv.csv",
                                       ["model", "average_precision", "f2", "precision", "recall"]),
            "permutation_importance": _read_csv(d / "permutation_importance.csv",
                                                ["feature", "importance_mean", "importance_std"]),
            "history": history,
        })


def _json_safe(value):
    """Replaces NaN/inf (valid in Python's json module, invalid in JSON) with None."""
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if isinstance(value, dict):
        return {k: _json_safe(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_json_safe(v) for v in value]
    return value


def _history_entry(meta: dict) -> dict:
    tn, fp, fn, tp = meta["test_confusion_matrix_tn_fp_fn_tp"]
    return {
        "model_version": meta["model_version"],
        "model_name": meta["model_name"],
        "caught": tp,
        "failures": tp + fn,
        "false_alarms": fp,
        "precision": meta["test_metrics"]["precision"],
        "recall": meta["test_metrics"]["recall"],
        "average_precision": meta["test_metrics"]["average_precision"],
    }


def _read_csv(path: Path, columns: List[str]) -> List[dict]:
    with path.open(newline="") as f:
        rows = list(csv.DictReader(f))
    out = []
    for row in rows:
        item = {}
        for c in columns:
            value = row[c]
            try:
                item[c] = float(value)
            except ValueError:
                item[c] = value
        out.append(item)
    return out


@lru_cache(maxsize=1)
def get_model() -> FaultLensModel:
    return FaultLensModel(load_settings().artifact_dir)
