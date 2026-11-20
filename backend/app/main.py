"""FaultLens prediction API.

Run from backend/:  .venv/bin/uvicorn app.main:app --reload --port 8000
"""
from typing import Optional

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from . import auth, chat, db
from .batch import UploadError, parse_upload
from .config import load_settings
from .model import get_model
from .schemas import (
    RANGES,
    BatchResponse,
    BatchRow,
    BatchSummary,
    HealthResponse,
    MachineReading,
    ModelInfo,
    Prediction,
)

settings = load_settings()
db.init_db()
app = FastAPI(title="FaultLens API", version="0.3.0",
              description="Machine-failure risk predictions from the FaultLens model trained on AI4I 2020 (synthetic).")
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.allowed_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)
app.include_router(auth.router)
app.include_router(chat.router)


def _model():
    try:
        return get_model()
    except Exception as exc:  # artifact missing or unreadable
        raise HTTPException(status_code=503, detail=f"Model artifact not available: {exc}")


@app.get("/health", response_model=HealthResponse)
def health():
    try:
        get_model()
        loaded = True
    except Exception:
        loaded = False
    return HealthResponse(status="ok", model_loaded=loaded)


@app.get("/model/info", response_model=ModelInfo)
def model_info():
    m = _model()
    meta = m.metadata
    return ModelInfo(
        model_version=m.version,
        model_name=meta["model_name"],
        mode="trained_model",
        threshold=m.threshold,
        trained_at_utc=meta["trained_at_utc"],
        features=meta["features"],
        dataset=meta["dataset"],
        dataset_note=meta["dataset_note"],
        score_note=meta["score_note"],
        input_ranges={k: {"min": lo, "max": hi} for k, (lo, hi) in RANGES.items()},
    )


@app.get("/model/metrics")
def model_metrics():
    return _model().metrics()


@app.get("/model/telemetry")
def telemetry_metrics():
    """Verified results of the separate Azure telemetry model (failure within 24 h)."""
    return _model().telemetry()


@app.get("/reference")
def reference():
    """Typical ranges and failure-mode rules from the AI4I dataset, used to guide manual entry."""
    return _model().reference()


@app.post("/predict", response_model=Prediction)
def predict(reading: MachineReading, label: Optional[str] = None, save: bool = True,
            user: Optional[auth.User] = Depends(auth.current_user)):
    result = _model().predict([reading])[0]
    if user and save:
        db.save_prediction(
            user.id, "manual", (label or "Manual entry")[:80],
            summary={"probability": result.probability, "prediction": result.prediction,
                     "risk_level": result.risk_level, "model_version": result.model_version},
            detail={"reading": reading.model_dump(), "result": result.model_dump()},
        )
    return result


@app.post("/predict/sweep")
def predict_sweep(reading: MachineReading, points: int = 24):
    """What-if curves: the model's probability as each reading moves across its range, others held fixed.
    Never saved to history."""
    points = max(5, min(points, 60))
    m = _model()
    variants, index = [], []
    for field, (lo, hi) in RANGES.items():
        for i in range(points):
            value = lo + (hi - lo) * i / (points - 1)
            variants.append(reading.model_copy(update={field: round(value, 3)}))
            index.append((field, round(value, 3)))
    for t in ("L", "M", "H"):
        variants.append(reading.model_copy(update={"type": t}))
        index.append(("type", t))
    results = m.predict([reading] + variants)
    sweeps: dict = {}
    for (field, value), pred in zip(index, results[1:]):
        sweeps.setdefault(field, []).append({"value": value, "probability": pred.probability})
    return {"base": results[0], "threshold": m.threshold, "sweeps": sweeps, "model_version": m.version}


@app.post("/predict/batch", response_model=BatchResponse)
async def predict_batch(file: UploadFile = File(...), user: Optional[auth.User] = Depends(auth.current_user)):
    m = _model()
    content = await file.read(settings.max_upload_bytes + 1)
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail=f"File is larger than {settings.max_upload_bytes // 1_000_000} MB.")
    try:
        valid, errors, rows_read = parse_upload(content, settings.max_upload_rows)
    except UploadError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    predictions = m.predict([reading for _, _, reading in valid])
    results = [
        BatchRow(line=line, product_id=pid, reading=reading, result=pred)
        for (line, pid, reading), pred in zip(valid, predictions)
    ]
    results.sort(key=lambda r: r.result.probability, reverse=True)
    response = BatchResponse(
        filename=file.filename or "upload.csv",
        summary=BatchSummary(
            rows_read=rows_read,
            valid=len(results),
            errors=len(errors),
            flagged=sum(r.result.prediction for r in results),
        ),
        results=results,
        errors=errors,
        model_version=m.version,
    )
    if user:
        db.save_prediction(user.id, "batch", response.filename[:80],
                           summary={**response.summary.model_dump(), "model_version": m.version},
                           detail=response.model_dump())
    return response


@app.get("/history")
def history(user: auth.User = Depends(auth.require_user)):
    return db.list_predictions(user.id)


@app.get("/history/{prediction_id}")
def history_item(prediction_id: int, user: auth.User = Depends(auth.require_user)):
    item = db.get_prediction(user.id, prediction_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Saved prediction not found.")
    return item


@app.delete("/history/{prediction_id}", status_code=204)
def history_delete(prediction_id: int, user: auth.User = Depends(auth.require_user)):
    if not db.delete_prediction(user.id, prediction_id):
        raise HTTPException(status_code=404, detail="Saved prediction not found.")
