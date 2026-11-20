"""Ask FaultLens: a grounded assistant backed by an OpenAI-compatible chat API (Groq by default).

The model only sees the project's own verified files and can call one tool, which runs
the trained FaultLens model. The API key stays on the server.
"""
import json
import time
from typing import List, Literal, Optional

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ValidationError

from .config import load_settings
from .model import get_model
from .schemas import MachineReading

router = APIRouter(tags=["assistant"])

MAX_TOOL_ROUNDS = 3
TIMEOUT_SECONDS = 45

PREDICT_TOOL = {
    "type": "function",
    "function": {
        "name": "predict_machine",
        "description": "Run the trained FaultLens model (faultlens-0.3.0) on one machine's six readings and "
                       "return its calibrated failure probability, decision and derived quantities.",
        "parameters": {
            "type": "object",
            "properties": {
                "type": {"type": "string", "enum": ["L", "M", "H"]},
                "air_temperature_k": {"type": "number"},
                "process_temperature_k": {"type": "number"},
                "rotational_speed_rpm": {"type": "number"},
                "torque_nm": {"type": "number"},
                "tool_wear_min": {"type": "number"},
            },
            "required": ["type", "air_temperature_k", "process_temperature_k",
                         "rotational_speed_rpm", "torque_nm", "tool_wear_min"],
        },
    },
}


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    messages: List[ChatMessage] = Field(min_length=1, max_length=30)
    page: Optional[str] = Field(default=None, max_length=40)


class ChatResponse(BaseModel):
    reply: str
    sources: List[str]
    used_model: bool


def _r(x, digits=3):
    return round(x, digits) if isinstance(x, float) else x


def _grounding() -> str:
    """The verified facts the assistant may use, kept compact to stay inside free-tier token limits."""
    m = get_model()
    metrics = m.metrics()
    reference = m.reference()
    evaluation = {
        "model": f"{metrics['model_version']} ({metrics['model_name']})",
        "trained": metrics["trained_at_utc"][:10],
        "decision_threshold": _r(metrics["threshold"]),
        "dataset": metrics["dataset"],
        "test_metrics_with_95ci": {k: [_r(v["point"]), _r(v["ci95_low"]), _r(v["ci95_high"])]
                                   for k, v in metrics["test_metrics_ci95"].items()},
        "confusion_tn_fp_fn_tp": metrics["confusion_matrix_tn_fp_fn_tp"],
        "failure_mode_recall": {f["failure_mode"]: f"{f['caught']}/{f['test_rows_with_mode']}"
                                for f in metrics["failure_mode_recall"] if f["test_rows_with_mode"]},
        "top_cv_candidates_pr_auc": {c["model"]: _r(c["average_precision"]) for c in metrics["cv_comparison"][:5]},
        "permutation_importance": {p["feature"]: _r(p["importance_mean"]) for p in metrics["permutation_importance"]},
        "version_history": [{k: _r(h[k]) for k in ("model_version", "caught", "failures", "false_alarms", "average_precision")}
                            for h in metrics["history"]],
    }
    ranges = {f: {"typical_p05_p95": [s["all"]["p05"], s["all"]["p95"]], "median": s["all"]["median"],
                  "failed_median": s["failure"]["median"]} for f, s in reference["fields"].items()}
    facts = {
        "evaluation.json/metadata.json": evaluation,
        "reference_ranges.json": {"typical_ranges": ranges,
                                  "failure_rules": {fm["code"]: fm["rule"] for fm in reference["failure_modes"]}},
    }
    telemetry_meta = m.artifact_dir.parent / "telemetry" / "metadata.json"
    if telemetry_meta.exists():
        t = json.loads(telemetry_meta.read_text())
        facts["telemetry/metadata.json"] = {
            "model": t.get("model_version"), "task": t.get("task"),
            "test_metrics": {k: _r(v) for k, v in (t.get("test_metrics") or {}).items()},
            "event_recall_24h": f"{round(t['test_event_recall_24h'] * t['test_failure_events'])}/{t['test_failure_events']}",
            "false_alerts_per_machine_week": _r(t.get("test_false_alerts_per_machine_week")),
            "note": t.get("interpretation_note"),
        }
    return json.dumps(facts, separators=(",", ":"), default=str)


SYSTEM_RULES = """You are Ask FaultLens, the assistant inside FaultLens, a university demo that estimates machine-failure risk with a model trained on the synthetic UCI AI4I 2020 dataset.

Rules:
- Answer only from the PROJECT FACTS below or from a predict_machine tool result. If they do not contain the answer, say you don't know and suggest where in the app to look. Never invent numbers, machines, customers or results.
- When the user gives machine readings or asks how risky a configuration is, call predict_machine instead of guessing.
- Name your source in a final line starting "Source:" (e.g. "Source: evaluation.json" or "Source: trained model prediction").
- Distinguish the trained model's calibrated failure probability from the Simulator's simulated 0-100 risk index, which comes from illustrative demo rules, not the model.
- The data is synthetic: never present results as validated for real industrial equipment.
- Explain plainly for maintenance staff, in at most about 150 words unless asked for more. Write plain text only: no markdown, no asterisks, no tables.\n- For rule comparisons use dataset_rule_checks from the tool result; never compare numbers yourself.

PROJECT FACTS:
"""


def _call_llm(client: httpx.Client, settings, messages: list) -> dict:
    def send():
        return client.post(
            f"{settings.assistant_base_url}/chat/completions",
            headers={"Authorization": f"Bearer {settings.assistant_api_key}"},
            json={"model": settings.assistant_model, "messages": messages, "tools": [PREDICT_TOOL],
                  "tool_choice": "auto", "temperature": 0.2, "max_tokens": 700},
        )

    r = send()
    if r.status_code == 429:
        # Free tiers limit tokens per minute; honour a short Retry-After once before giving up.
        try:
            wait = float(r.headers.get("retry-after", "0"))
        except ValueError:
            wait = 0
        if 0 < wait <= 10:
            time.sleep(wait)
            r = send()
    if r.status_code == 429:
        raise HTTPException(status_code=429, detail="The assistant is busy right now (rate limit). Wait a few seconds and ask again.")
    if r.status_code in (401, 403):
        raise HTTPException(status_code=503, detail="The assistant's API key was rejected. Check ASSISTANT_API_KEY in backend/.env.")
    if r.status_code >= 400:
        raise HTTPException(status_code=502, detail=f"The assistant service returned an error ({r.status_code}).")
    return r.json()["choices"][0]["message"]


def _run_tool(call: dict) -> str:
    try:
        args = json.loads(call["function"]["arguments"] or "{}")
        reading = MachineReading(**args)
    except (ValueError, ValidationError) as exc:
        return json.dumps({"error": f"Invalid readings: {exc}"})
    result = get_model().predict([reading])[0]
    # Give the assistant the dataset's rule checks precomputed, so it never has to compare numbers itself.
    d = result.derived
    limit = {"L": 11000, "M": 12000, "H": 13000}[reading.type]
    checks = {
        "heat_dissipation_rule_triggered": d.temperature_difference_k < 8.6 and reading.rotational_speed_rpm < 1380,
        "power_rule_triggered": d.power_w < 3500 or d.power_w > 9000,
        "overstrain_rule_triggered": d.strain_min_nm > limit,
        "overstrain_limit_min_nm": limit,
        "strain_percent_of_limit": round(d.strain_min_nm / limit * 100, 1),
    }
    return json.dumps({**result.model_dump(), "dataset_rule_checks": checks})


@router.post("/chat", response_model=ChatResponse)
def chat(body: ChatRequest):
    settings = load_settings()
    if not settings.assistant_api_key or not settings.assistant_model:
        raise HTTPException(status_code=503, detail="The assistant isn't set up yet: add ASSISTANT_API_KEY and ASSISTANT_MODEL to backend/.env.")
    page = f"\nThe user is on the {body.page} page." if body.page else ""
    messages = [{"role": "system", "content": SYSTEM_RULES + _grounding() + page}]
    messages += [m.model_dump() for m in body.messages]
    used_model = False
    try:
        with httpx.Client(timeout=TIMEOUT_SECONDS) as client:
            for _ in range(MAX_TOOL_ROUNDS + 1):
                reply = _call_llm(client, settings, messages)
                calls = reply.get("tool_calls") or []
                if not calls:
                    break
                messages.append({"role": "assistant", "content": reply.get("content") or "", "tool_calls": calls})
                for call in calls:
                    used_model = True
                    messages.append({"role": "tool", "tool_call_id": call["id"], "content": _run_tool(call)})
            else:
                raise HTTPException(status_code=502, detail="The assistant did not finish its answer.")
    except httpx.HTTPError:
        raise HTTPException(status_code=504, detail="The assistant service didn't respond. Try again in a moment.")

    text = (reply.get("content") or "").replace("**", "").strip()
    sources = [line.split(":", 1)[1].strip().rstrip(".") for line in text.splitlines()
               if line.strip().lower().startswith("source:")]
    return ChatResponse(reply=text, sources=sources, used_model=used_model)
