"""Runtime settings, read once from environment variables (and backend/.env if present)."""
import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


def _path(value: str) -> Path:
    path = Path(value)
    return path if path.is_absolute() else (BACKEND_DIR / path).resolve()


@dataclass(frozen=True)
class Settings:
    artifact_dir: Path
    allowed_origins: tuple
    max_upload_rows: int
    max_upload_bytes: int
    database_path: Path
    assistant_api_key: str
    assistant_model: str
    assistant_base_url: str


def load_settings() -> Settings:
    return Settings(
        database_path=_path(os.getenv("FAULTLENS_DATABASE", "data/faultlens.db")),
        assistant_api_key=os.getenv("ASSISTANT_API_KEY", "").strip(),
        assistant_model=os.getenv("ASSISTANT_MODEL", "").strip(),
        assistant_base_url=os.getenv("ASSISTANT_BASE_URL", "https://api.groq.com/openai/v1").rstrip("/"),
        artifact_dir=_path(os.getenv("FAULTLENS_ARTIFACT_DIR", "../ml/artifacts/ai4i")),
        allowed_origins=tuple(
            origin.strip()
            for origin in os.getenv(
                "FAULTLENS_ALLOWED_ORIGINS", "http://localhost:3000,https://localhost:3000,http://127.0.0.1:3000,https://127.0.0.1:3000"
            ).split(",")
            if origin.strip()
        ),
        max_upload_rows=int(os.getenv("FAULTLENS_MAX_UPLOAD_ROWS", "10000")),
        max_upload_bytes=int(os.getenv("FAULTLENS_MAX_UPLOAD_BYTES", "2000000")),
    )
