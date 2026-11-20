"""Request and response contracts for the prediction API."""
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

# Accepted input ranges: the observed span of each AI4I 2020 feature, rounded outward.
# Values outside these ranges would ask the model to extrapolate, so they are rejected.
RANGES = {
    "air_temperature_k": (295.0, 305.0),
    "process_temperature_k": (305.0, 314.0),
    "rotational_speed_rpm": (1168.0, 2886.0),
    "torque_nm": (3.8, 76.6),
    "tool_wear_min": (0.0, 253.0),
}

RiskLevel = Literal["low", "moderate", "high", "critical"]


class MachineReading(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["L", "M", "H"] = Field(description="Product quality variant")
    air_temperature_k: float = Field(ge=RANGES["air_temperature_k"][0], le=RANGES["air_temperature_k"][1])
    process_temperature_k: float = Field(
        ge=RANGES["process_temperature_k"][0], le=RANGES["process_temperature_k"][1]
    )
    rotational_speed_rpm: float = Field(
        ge=RANGES["rotational_speed_rpm"][0], le=RANGES["rotational_speed_rpm"][1]
    )
    torque_nm: float = Field(ge=RANGES["torque_nm"][0], le=RANGES["torque_nm"][1])
    tool_wear_min: float = Field(ge=RANGES["tool_wear_min"][0], le=RANGES["tool_wear_min"][1])


class DerivedQuantities(BaseModel):
    temperature_difference_k: float
    power_w: float
    strain_min_nm: float


class Prediction(BaseModel):
    prediction: Literal[0, 1]
    probability: float = Field(ge=0.0, le=1.0, description="Calibrated failure probability")
    threshold: float
    risk_level: RiskLevel
    derived: DerivedQuantities
    model_version: str
    mode: Literal["trained_model"] = "trained_model"


class BatchRow(BaseModel):
    line: int = Field(description="Line number in the uploaded file (header is line 1)")
    product_id: Optional[str] = None
    reading: MachineReading
    result: Prediction


class BatchError(BaseModel):
    line: int
    message: str


class BatchSummary(BaseModel):
    rows_read: int
    valid: int
    errors: int
    flagged: int


class BatchResponse(BaseModel):
    filename: str
    summary: BatchSummary
    results: List[BatchRow]
    errors: List[BatchError]
    model_version: str
    mode: Literal["trained_model"] = "trained_model"


class HealthResponse(BaseModel):
    status: Literal["ok"]
    model_loaded: bool


class ModelInfo(BaseModel):
    model_version: str
    model_name: str
    mode: Literal["trained_model"]
    threshold: float
    trained_at_utc: str
    features: List[str]
    dataset: str
    dataset_note: str
    score_note: str
    input_ranges: dict
