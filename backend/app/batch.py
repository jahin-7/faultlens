"""Parses and validates an uploaded CSV of machine readings."""
import io
from typing import List, Optional, Tuple

import pandas as pd
from pydantic import ValidationError

from .model import FEATURE_COLUMNS
from .schemas import BatchError, MachineReading

# Each API field accepts the AI4I column name or the API's own snake_case name.
COLUMN_ALIASES = {field: {field.lower(), column.lower()} for field, column in FEATURE_COLUMNS.items()}
PRODUCT_ID_ALIASES = {"product id", "product_id"}


class UploadError(ValueError):
    """The file as a whole can't be read (wrong format, missing columns, too large)."""


def _match_columns(columns: List[str]) -> Tuple[dict, Optional[str]]:
    normalized = {c.strip().lstrip("﻿").lower(): c for c in columns}
    mapping, missing = {}, []
    for field, aliases in COLUMN_ALIASES.items():
        found = next((normalized[a] for a in aliases if a in normalized), None)
        if found is None:
            missing.append(FEATURE_COLUMNS[field])
        else:
            mapping[field] = found
    if missing:
        raise UploadError("Missing required column(s): " + ", ".join(missing))
    product_id = next((normalized[a] for a in PRODUCT_ID_ALIASES if a in normalized), None)
    return mapping, product_id


def _first_error(exc: ValidationError) -> str:
    err = exc.errors()[0]
    field = err["loc"][0] if err.get("loc") else "row"
    column = FEATURE_COLUMNS.get(field, field)
    return f"{column}: {err['msg']}"


def parse_upload(content: bytes, max_rows: int) -> Tuple[List[Tuple[int, Optional[str], MachineReading]], List[BatchError], int]:
    """Returns (valid rows as (line, product_id, reading), row errors, rows read)."""
    if not content.strip():
        raise UploadError("The file is empty.")
    try:
        frame = pd.read_csv(io.BytesIO(content), dtype=str, keep_default_na=False, encoding="utf-8-sig")
    except (UnicodeDecodeError, pd.errors.ParserError) as exc:
        raise UploadError(f"Could not read the file as CSV ({exc.__class__.__name__}).")
    if len(frame) == 0:
        raise UploadError("The file has a header but no data rows.")
    if len(frame) > max_rows:
        raise UploadError(f"The file has {len(frame)} rows; the limit is {max_rows}.")

    mapping, product_col = _match_columns(list(frame.columns))
    valid, errors = [], []
    for index, row in frame.iterrows():
        line = int(index) + 2  # header is line 1
        raw = {field: str(row[col]).strip() for field, col in mapping.items()}
        blank = [FEATURE_COLUMNS[f] for f, v in raw.items() if v == ""]
        if blank:
            errors.append(BatchError(line=line, message="Missing value: " + ", ".join(blank)))
            continue
        raw["type"] = raw["type"].upper()
        try:
            reading = MachineReading(**raw)
        except ValidationError as exc:
            errors.append(BatchError(line=line, message=_first_error(exc)))
            continue
        product_id = None
        if product_col:
            product_id = str(row[product_col]).strip() or None
        valid.append((line, product_id, reading))
    return valid, errors, len(frame)
