# FaultLens — Phase Plan

**Deadline:** December 9, 2026 (December 10 is buffer only)
**Written:** November 20, 2026
**Design reference:** FaultLens UI Mockup — https://claude.ai/artifact/WJ8deShqG3mSyFNAEmnnwq

## Where we are

| Done | Evidence |
|---|---|
| AI4I model v1 → v3 trained on Kaggle | `faultlens-kaggle-training` (Versions 1–3), ZIPs in `~/Downloads/faultlens_v{1,2,3}_kaggle/` |
| Selected model: faultlens-0.3.0 (RF + HistGB ensemble, calibrated, threshold 0.482) | Test: precision 0.915, recall 0.843, PR-AUC 0.903 [0.83–0.97] |
| Telemetry model on Azure PdM (failure within 24 h) | `faultlens-azure-telemetry-training`, ZIP in `~/Downloads/faultlens_azure_kaggle/`; scores are an upper bound (synthetic data) |
| Interactive UI mockup | Overview, Simulator, Analyze data (manual + CSV), Model Lab, Ask FaultLens assistant |

Environment on this Mac: Node 26.4, npm 11.17, Python 3.9.6, git. The backend must pin **scikit-learn 1.6.1** (the version the model was trained with).

## Phases

### Phase 0 — Project setup · Nov 20–21 · ✅ done Nov 20
- Create `~/faultlens/` with `backend/`, `frontend/`, `ml/`, `notebooks/`, `docs/`; `git init`; `.gitignore` (venvs, `node_modules`, model binaries, `.env`).
- Copy v3 artifacts to `ml/artifacts/ai4i/` and the telemetry artifacts to `ml/artifacts/telemetry/`; copy the three notebooks to `notebooks/`.
- Verify the v3 model reloads in the backend venv and reproduces the exported test scores.
- Install the design skill: Impeccable (project scope, design hook on, telemetry off) — done Nov 20. `/impeccable init` runs at the start of Phase 2 in a Claude Code session opened in `~/faultlens`.
- **Done when:** model smoke test passes locally; repo has its first commit.

### Phase 1 — Prediction API (FastAPI) · Nov 21–23 · ✅ done Nov 20 (19/19 tests)
- `GET /health`, `GET /model/info` (version, mode, threshold, trained date).
- `POST /predict` — one machine (manual entry). Pydantic validation: type L/M/H, each reading inside the AI4I range, no missing values; clear 422 errors.
- `POST /predict/batch` — CSV upload: header check, per-row validation with row-numbered errors, scores valid rows, returns summary + rows; in-memory only, size limit (10,000 rows). Optional CSV export of results.
- `GET /model/metrics` — serves verified numbers straight from `metadata.json` / `evaluation.json` (Model Lab reads only this).
- CORS restricted to the local frontend origin; never load user-supplied pickle/joblib.
- `GET /reference` — typical ranges (from all 10,000 AI4I rows) and the official failure-mode rules, for the manual-entry guidance.
- pytest: request validation, response schema, probability range, batch error rows, model reload, no leakage columns in features.
- **Done when:** all tests pass; `curl` examples in the README work.

### Phase 2 — Frontend (Next.js 16 + TypeScript) · Nov 24–28 · ✅ done Nov 20 (switched from Vite to Next.js at the user's request)
- Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Recharts, lucide-react; `/api/*` proxied to FastAPI.
- Visual world chosen through Impeccable's decision round: Dot-Matrix Monochrome (user-pinned, Nothing OS-inspired), heavy motion at the user's request.
- Added at the user's request: demo sign up / sign in and saved prediction history (local SQLite).
- App shell and design tokens from the mockup (dark industrial, amber/teal/red, Inter + JetBrains Mono).
- Pages: **Overview**, **Machines** (search, status filter, detail view), **Simulator** (demo rules via `MockPredictionService`), **Analyze data** (Enter manually first — example CNC machines, per-field examples, typical-range bars, physics checks, failure definitions; then Upload CSV — both via `ApiPredictionService`), **Alerts** (severity filters, link to machine), **Model Lab** (from `/model/metrics` only).
- Typed `PredictionService` interface; mode badge "Prototype / simulated" vs "Trained model" shown only when the API confirms `mode: trained_model`; loading, empty and API-down states; never silently fall back to mock output.
- Vitest + Testing Library: routes render, presets, filters, mode labels, backend-unavailable state; `npm run build` passes.
- **Done when:** every route works with no dead buttons; manual and CSV prediction work end to end against the local API.

### Phase 3 — Ask FaultLens assistant · ✅ live Nov 20 on Groq (openai/gpt-oss-120b), grounded + tool-calling verified
- Needs: your xAI Grok API key (stored only in `backend/.env`, never in the frontend or git).
- `POST /chat` on the backend proxies to Grok. Grounding: system prompt carries `metadata.json`, `evaluation.json`, the model card and dataset notes; one tool, `predict_machine`, calls our own `/predict` so answers about a machine use the real model.
- Rules: answer only from that context, cite the source file, say "I don't know" otherwise, never invent metrics; rate limit and short timeouts; friendly error when the key is missing.
- Frontend chat panel as in the mockup (suggested questions per page).
- Check xAI's current API docs at build time for model name and tool-calling format.
- **Done when:** scripted test questions return grounded answers; a question outside the data gets a refusal, not a guess.

### Phase 4 — Polish and hardening · Dec 2–4 · partly done Nov 20: dark mode, draggable sliders, security headers, HTTPS dev, mobile layout
- Design skill passes: critique and audit on each page, then polish; accessibility (contrast, keyboard, labels), responsive down to phone width, reduced motion.
- Edge cases: malformed CSV, huge files, API timeouts, empty states.
- Stretch only if ahead: telemetry model endpoint and a Machines-page 24 h warning.

### Phase 5 — Documentation · Dec 4–6
- `README.md` (setup, run commands, structure, prototype vs trained mode, limitations).
- `docs/PROJECT_SCOPE.md`, `DATASET_CARD.md`, `MODEL_CARD.md`, `EXPERIMENTS.md` (v1→v3, CV table, CIs, failure modes, telemetry ablation), `DEMO_SCRIPT.md`.
- Citation: Matzka, S. (2020). AI4I 2020 Predictive Maintenance Dataset. UCI ML Repository. DOI 10.24432/C5HS5C.

### Phase 6 — Verification · Dec 7–8
- Re-run the final notebook from a clean Kaggle session; confirm metrics match `metadata.json`.
- Fresh-clone setup test following the README exactly; full test suite; end-to-end demo run.

### Dec 9 — Rehearsal and freeze · Dec 10 buffer

## Impeccable in this project

Installed Nov 20 at project scope (`.claude/skills/impeccable`, v4.10.0; engine v0.1.27; telemetry off). Its hooks live in `.claude/settings.local.json` and only load in a Claude Code session started inside `~/faultlens`.

**What runs automatically (the design hook)**
- After every Edit/Write on a UI file: fast detector checks (62 deterministic rules, e.g. cramped padding, skipped headings, low contrast, AI-template tells).
- At the end of each turn: a full-rule deep pass. Findings come back before work is called done, so they get fixed in the same turn.

**What runs by command, per phase**

| Phase | Command | Target | Purpose |
|---|---|---|---|
| 2 start | `/impeccable init` | whole app | Writes `PRODUCT.md`: users (supervisors, technicians, evaluators), task, constraints (demo only, simulated vs trained labels, no invented metrics). Mode: **Operate** (dashboard/tool UI). |
| 2 start | `/impeccable shape` | Analyze data page | Plans the manual-entry form, example machines and CSV flow before code. |
| 2 build | (new-work, Operate mode) | each page | Builds from the approved mockup; reads `craft-floor.md` before every UI edit. |
| 2 end | `/impeccable document` | app | Writes `DESIGN.md` from the built tokens and components so later changes stay on-brand. |
| 2 end | `/impeccable extract` | components | Pulls repeated pieces (cards, chips, range bars, tables) into shared components. |
| 3 | `/impeccable shape` → build | Ask FaultLens panel | Chat panel UX: suggested questions, sources, loading and error states. |
| 4 | `/impeccable critique` | Overview, Analyze, Model Lab | Scored UX review; fix the top-ranked issues. |
| 4 | `/impeccable audit` | whole app | Accessibility, performance, responsive, theming; findings ranked P0–P3, fix P0–P1. |
| 4 | `/impeccable clarify` | forms and errors | Plain-language labels and validation messages. |
| 4 | `/impeccable harden` | Analyze data, chat | Bad CSVs, API down, timeouts, empty and overflow states. |
| 4 | `/impeccable adapt` | all pages | Tablet and phone layouts. |
| 4 end | `/impeccable polish` | all pages | Final pass before the demo. |
| 6 | `npx impeccable detect http://localhost:5173` | running app | Last rendered-page scan (contrast, tiny text) before the freeze. |

Rules we keep: the brief wins (dark industrial look, simulated vs trained labelling); refinement preserves copy and facts — Impeccable may restyle, never change metrics or claims.

## If time gets tight, cut in this order
1. Telemetry model in the app (keep it in Model Lab and the report).
2. CSV export of results.
3. Assistant suggested-question extras (keep the grounded chat itself).
4. Animations and decorative polish.

Never cut: held-out evaluation integrity, leakage checks, validated API, clear simulated vs trained labels, documentation.

## Out of scope (per spec and your call: this is a local demo, not a deployable product)
Deployment or public hosting, authentication, payments, databases, real equipment integration. Everything runs on this laptop for the presentation.
