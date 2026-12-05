// Typed client for the FastAPI backend. Requests go to /api/*, which next.config.ts
// rewrites to the backend, so the browser sees one origin and session cookies just work.
import type {
  BatchResponse,
  ChatMessage,
  ChatReply,
  HistoryItem,
  MachineReading,
  ModelInfo,
  ModelMetrics,
  Prediction,
  ReferenceData,
  SweepResponse,
  TelemetryMetrics,
  User,
} from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function describe(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { loc?: unknown[]; msg?: string };
    const field = Array.isArray(first.loc) ? String(first.loc[first.loc.length - 1]) : "";
    return field ? `${field.replace(/_/g, " ")}: ${first.msg}` : String(first.msg);
  }
  return "Something went wrong.";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { credentials: "same-origin", ...init });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiError(0, "Can't reach the FaultLens server. Is the backend running on port 8000?");
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status >= 500 && body === null) {
      throw new ApiError(res.status, "Can't reach the FaultLens server. Is the backend running on port 8000?");
    }
    throw new ApiError(res.status, describe(body?.detail));
  }
  return body as T;
}

const json = (data: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

export const api = {
  modelInfo: () => request<ModelInfo>("/model/info"),
  metrics: () => request<ModelMetrics>("/model/metrics"),
  reference: () => request<ReferenceData>("/reference"),
  predict: (reading: MachineReading, opts: { label?: string; save?: boolean } = {}) => {
    const q = new URLSearchParams();
    if (opts.label) q.set("label", opts.label);
    if (opts.save === false) q.set("save", "false");
    const qs = q.toString();
    return request<Prediction>(`/predict${qs ? `?${qs}` : ""}`, json(reading));
  },
  telemetry: () => request<TelemetryMetrics>("/model/telemetry"),
  sweep: (reading: MachineReading, signal?: AbortSignal) =>
    request<SweepResponse>("/predict/sweep?points=28", { ...json(reading), signal }),
  predictBatch: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<BatchResponse>("/predict/batch", { method: "POST", body: form });
  },
  me: () => request<User | null>("/auth/me"),
  signup: (name: string, email: string, password: string) => request<User>("/auth/signup", json({ name, email, password })),
  login: (email: string, password: string) => request<User>("/auth/login", json({ email, password })),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  demo: () => request<User>("/auth/demo", { method: "POST" }),
  history: () => request<HistoryItem[]>("/history"),
  deleteHistory: (id: number) => request<void>(`/history/${id}`, { method: "DELETE" }),
  chat: (messages: ChatMessage[], page?: string) => request<ChatReply>("/chat", json({ messages, page })),
};
