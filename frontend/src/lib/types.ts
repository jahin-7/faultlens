// Contracts mirrored from backend/app/schemas.py. Keep the two in sync.

export type ProductType = "L" | "M" | "H";
export type RiskLevel = "low" | "moderate" | "high" | "critical";

export interface MachineReading {
  type: ProductType;
  air_temperature_k: number;
  process_temperature_k: number;
  rotational_speed_rpm: number;
  torque_nm: number;
  tool_wear_min: number;
}

export interface Prediction {
  prediction: 0 | 1;
  probability: number;
  threshold: number;
  risk_level: RiskLevel;
  derived: { temperature_difference_k: number; power_w: number; strain_min_nm: number };
  model_version: string;
  mode: "trained_model";
}

export interface BatchRow {
  line: number;
  product_id: string | null;
  reading: MachineReading;
  result: Prediction;
}

export interface BatchResponse {
  filename: string;
  summary: { rows_read: number; valid: number; errors: number; flagged: number };
  results: BatchRow[];
  errors: { line: number; message: string }[];
  model_version: string;
  mode: "trained_model";
}

export interface SweepPoint<V = number> {
  value: V;
  probability: number;
}

export interface SweepResponse {
  base: Prediction;
  threshold: number;
  model_version: string;
  sweeps: {
    air_temperature_k: SweepPoint[];
    process_temperature_k: SweepPoint[];
    rotational_speed_rpm: SweepPoint[];
    torque_nm: SweepPoint[];
    tool_wear_min: SweepPoint[];
    type: SweepPoint<ProductType>[];
  };
}

export interface ModelInfo {
  model_version: string;
  model_name: string;
  mode: "trained_model";
  threshold: number;
  trained_at_utc: string;
  features: string[];
  dataset: string;
  dataset_note: string;
  score_note: string;
  input_ranges: Record<string, { min: number; max: number }>;
}

export interface MetricCI {
  point: number;
  ci95_low: number;
  ci95_high: number;
}

export interface ModelMetrics {
  model_version: string;
  model_name: string;
  trained_at_utc: string;
  threshold: number;
  dataset: {
    name: string;
    source: string;
    doi: string;
    note: string;
    positive_rate: number;
    development_rows: number;
    test_rows: number;
  };
  test_metrics: Record<string, number>;
  test_metrics_ci95: Record<string, MetricCI>;
  confusion_matrix_tn_fp_fn_tp: [number, number, number, number];
  calibration: { method: string; test_quality: Record<string, number> };
  failure_mode_recall: { failure_mode: string; test_rows_with_mode: number; caught: number; recall: number | null }[];
  cv_comparison: { model: string; average_precision: number; f2: number; precision: number; recall: number }[];
  permutation_importance: { feature: string; importance_mean: number; importance_std: number }[];
  history: {
    model_version: string;
    model_name: string;
    caught: number;
    failures: number;
    false_alarms: number;
    precision: number;
    recall: number;
    average_precision: number;
  }[];
}

export interface TelemetryMetrics {
  available: boolean;
  model_version: string;
  model_name: string;
  task: string;
  dataset: string;
  dataset_note: string;
  rows: { train: number; validation: number; test: number };
  split: Record<string, string>;
  decision_threshold: number;
  test_metrics: Record<string, number>;
  test_metrics_ci95_machine_bootstrap: Record<string, MetricCI>;
  test_confusion_matrix_tn_fp_fn_tp: [number, number, number, number];
  test_event_recall_24h: number;
  test_failure_events: number;
  test_false_alerts_per_machine_week: number;
  validation_feature_group_ablation: { feature_group: string; n_features: number; validation_average_precision: number; validation_roc_auc: number }[];
  interpretation_note: string;
  trained_at_utc: string;
  event_recall_by_component: { failure: string; events: number; alerted: number; event_recall: number }[];
}

export interface RangeStats {
  min: number;
  p05: number;
  p25: number;
  median: number;
  p75: number;
  p95: number;
  max: number;
}

export interface ReferenceData {
  source: string;
  source_url: string;
  failure_modes: { code: string; name: string; rule: string }[];
  generation_notes: Record<string, string>;
  fields: Record<string, { all: RangeStats; no_failure: RangeStats; failure: RangeStats }>;
  derived: Record<string, RangeStats>;
  type_share: Record<ProductType, number>;
}

export interface User {
  id: number;
  name: string;
  email: string;
  /** The shared demo account, which sees the sample fleet and alerts. */
  demo?: boolean;
}

export interface HistoryItem {
  id: number;
  created_at: string;
  kind: "manual" | "batch";
  label: string;
  summary: Record<string, number | string>;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatReply {
  reply: string;
  sources: string[];
  used_model: boolean;
}
