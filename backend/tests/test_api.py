"""API contract tests against the real exported model artifact."""
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import load_settings
from app.main import app
from app.model import FEATURE_COLUMNS, LEAKAGE_COLUMNS

ARTIFACT_DIR = load_settings().artifact_dir
pytestmark = pytest.mark.skipif(
    not (ARTIFACT_DIR / "faultlens_model.joblib").exists(),
    reason="Model artifact not present; extract the Kaggle ZIP into ml/artifacts/ai4i/",
)

client = TestClient(app)

NORMAL = {"type": "M", "air_temperature_k": 300.0, "process_temperature_k": 310.0,
          "rotational_speed_rpm": 1500, "torque_nm": 40.0, "tool_wear_min": 100}
HEAT_RISK = {"type": "M", "air_temperature_k": 303.5, "process_temperature_k": 311.6,
             "rotational_speed_rpm": 1330, "torque_nm": 52.0, "tool_wear_min": 90}
HEADER = ",".join(FEATURE_COLUMNS.values())


def csv_bytes(*lines):
    return ("\n".join(lines) + "\n").encode()


def test_health_reports_model_loaded():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "model_loaded": True}


def test_model_info_matches_metadata():
    meta = json.loads((ARTIFACT_DIR / "metadata.json").read_text())
    info = client.get("/model/info").json()
    assert info["mode"] == "trained_model"
    assert info["model_version"] == meta["model_version"]
    assert info["threshold"] == pytest.approx(meta["decision_threshold"])
    assert info["features"] == list(FEATURE_COLUMNS.values())


def test_features_exclude_target_and_failure_modes():
    info = client.get("/model/info").json()
    assert not set(info["features"]) & LEAKAGE_COLUMNS
    assert not {"UDI", "UID", "Product ID"} & set(info["features"])


def test_predict_normal_reading_is_low_risk():
    r = client.post("/predict", json=NORMAL)
    assert r.status_code == 200
    body = r.json()
    assert 0.0 <= body["probability"] <= 1.0
    assert body["prediction"] == 0
    assert body["risk_level"] == "low"
    assert body["mode"] == "trained_model"
    assert body["derived"]["temperature_difference_k"] == pytest.approx(10.0)


def test_predict_heat_dissipation_scenario_is_flagged():
    body = client.post("/predict", json=HEAT_RISK).json()
    assert body["prediction"] == 1
    assert body["probability"] >= body["threshold"]


@pytest.mark.parametrize("patch, field", [
    ({"type": "X"}, "type"),
    ({"torque_nm": 500}, "torque_nm"),
    ({"tool_wear_min": -1}, "tool_wear_min"),
    ({"air_temperature_k": "hot"}, "air_temperature_k"),
])
def test_predict_rejects_invalid_values(patch, field):
    r = client.post("/predict", json={**NORMAL, **patch})
    assert r.status_code == 422
    assert any(field in err["loc"] for err in r.json()["detail"])


def test_predict_rejects_missing_and_extra_fields():
    missing = {k: v for k, v in NORMAL.items() if k != "torque_nm"}
    assert client.post("/predict", json=missing).status_code == 422
    assert client.post("/predict", json={**NORMAL, "TWF": 1}).status_code == 422


def test_batch_scores_valid_rows_and_reports_bad_ones():
    content = csv_bytes(
        "Product ID," + HEADER,
        "M1,M,300,310,1500,40,100",
        "M2,M,303.5,311.6,1330,52,90",
        "M3,Z,300,310,1500,40,100",
        "M4,L,300,310,1500,,100",
        "M5,L,300,310,1500,999,100",
    )
    r = client.post("/predict/batch", files={"file": ("shift.csv", content, "text/csv")})
    assert r.status_code == 200
    body = r.json()
    assert body["summary"] == {"rows_read": 5, "valid": 2, "errors": 3, "flagged": 1}
    assert body["results"][0]["product_id"] == "M2"  # highest risk first
    assert [e["line"] for e in body["errors"]] == [4, 5, 6]
    assert "Missing value" in body["errors"][1]["message"]


def test_batch_accepts_snake_case_headers():
    content = csv_bytes(",".join(NORMAL.keys()), "m,300,310,1500,40,100")
    body = client.post("/predict/batch", files={"file": ("a.csv", content, "text/csv")}).json()
    assert body["summary"]["valid"] == 1
    assert body["results"][0]["reading"]["type"] == "M"


@pytest.mark.parametrize("content, message", [
    (b"", "empty"),
    (csv_bytes("Type,Torque [Nm]", "M,40"), "Missing required column"),
    (csv_bytes(HEADER), "no data rows"),
])
def test_batch_rejects_unusable_files(content, message):
    r = client.post("/predict/batch", files={"file": ("bad.csv", content, "text/csv")})
    assert r.status_code == 422
    assert message in r.json()["detail"]


def test_batch_matches_single_prediction():
    single = client.post("/predict", json=HEAT_RISK).json()
    content = csv_bytes(HEADER, "M,303.5,311.6,1330,52,90")
    batch = client.post("/predict/batch", files={"file": ("a.csv", content, "text/csv")}).json()
    assert batch["results"][0]["result"]["probability"] == pytest.approx(single["probability"])


def test_metrics_are_read_from_artifacts():
    meta = json.loads((ARTIFACT_DIR / "metadata.json").read_text())
    m = client.get("/model/metrics").json()
    assert m["test_metrics"] == meta["test_metrics"]
    assert m["confusion_matrix_tn_fp_fn_tp"] == meta["test_confusion_matrix_tn_fp_fn_tp"]
    assert m["history"][-1]["model_version"] == meta["model_version"]
    assert len(m["cv_comparison"]) > 3


def test_reference_has_ranges_and_failure_modes():
    ref = client.get("/reference").json()
    assert set(ref["fields"]) == set(FEATURE_COLUMNS) - {"type"}
    assert {fm["code"] for fm in ref["failure_modes"]} == {"TWF", "HDF", "PWF", "OSF", "RNF"}


def test_cors_allows_only_configured_origin():
    ok = client.options("/predict", headers={"Origin": "http://localhost:3000",
                                             "Access-Control-Request-Method": "POST"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:3000"
    bad = client.options("/predict", headers={"Origin": "http://evil.example",
                                              "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in bad.headers


def test_sweep_returns_model_curves_without_saving():
    r = client.post("/predict/sweep?points=10", json=HEAT_RISK)
    assert r.status_code == 200
    body = r.json()
    assert set(body["sweeps"]) == {"air_temperature_k", "process_temperature_k", "rotational_speed_rpm",
                                   "torque_nm", "tool_wear_min", "type"}
    assert all(len(v) == 10 for k, v in body["sweeps"].items() if k != "type")
    assert [p["value"] for p in body["sweeps"]["type"]] == ["L", "M", "H"]
    single = client.post("/predict", json=HEAT_RISK).json()
    assert body["base"]["probability"] == pytest.approx(single["probability"])
    # Raising rotational speed out of the heat-dissipation zone should lower the risk.
    rpm = body["sweeps"]["rotational_speed_rpm"]
    assert rpm[-1]["probability"] < body["base"]["probability"]
