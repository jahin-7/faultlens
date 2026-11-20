# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Next.js (App Router, TypeScript) frontend + FastAPI (Python) backend serving the trained scikit-learn model, with a local SQLite database for accounts and saved predictions. Chosen by the user on 2026-11-20 (Next.js over the original Vite plan). Runs locally for a demo; no deployment target.

## Users
Two audiences, served equally:
- **Maintenance staff** — factory supervisors and maintenance technicians checking machine condition during a shift, deciding which machine needs inspection first. They scan, enter readings, and act.
- **Evaluators** — a university panel watching a 3–5 minute live demo of the project, judging whether the ML work is real, honest and well presented. They need to follow along without explanation from the presenter.

## Product Purpose
FaultLens estimates machine-failure risk from six operating readings (product type, air and process temperature, rotational speed, torque, tool wear) using a model trained and evaluated on the UCI AI4I 2020 dataset. Users check one machine by hand or upload a CSV of many, see which machines to inspect, and understand why. Success: a user can go from readings to a defensible "inspect / no action" decision, and an evaluator can verify every number shown came from the real held-out evaluation.

## Positioning
Honest, verifiable predictive maintenance: every model number traces to an exported evaluation artifact (with confidence intervals), simulated demo content is labelled as such, and a grounded assistant explains results only from the project's own model files.

## Operating Context
- Local demo on a laptop, presented live; also used hands-on by a user exploring readings.
- Inputs: manual entry of one machine (with example CNC-shop machines and typical-range guidance) or a CSV upload in the AI4I column format.
- A second, separate model (Microsoft Azure Predictive Maintenance telemetry, failure within 24 h) appears in Model Lab as an upper-bound result.

## Capabilities and Constraints
- Pages: Overview, Machines (+ detail), Simulator, Analyze data (manual first, then CSV), Alerts, Model Lab, Ask FaultLens assistant; sign up / sign in; saved history of a user's predictions.
- Trained model: faultlens-0.3.0 (RF + HistGB ensemble, Platt-calibrated, decision threshold 0.482). Inputs outside the dataset's range are rejected.
- Assistant uses the xAI Grok API through the backend only, grounded in metadata.json / evaluation.json / reference ranges; it must say it doesn't know rather than guess. API key not yet provided.
- Accounts are demo-grade: local SQLite, hashed passwords, no email verification, no password reset.
- Terminology: "simulated risk index" (0–100, demo rules) vs "failure probability" (trained model). Never call the demo index a probability.

## Brand Commitments
Name: FaultLens. No logo or brand assets exist yet.

## Evidence on Hand
- Verified metrics: `ml/artifacts/ai4i/metadata.json`, `evaluation.json`, CV comparison, permutation importance, bootstrap CIs; version history v1–v3 in `ml/artifacts/ai4i/history/`.
- Typical ranges and official failure-mode rules: `ml/artifacts/ai4i/reference_ranges.json` (source: UCI dataset page).
- Telemetry model results: `ml/artifacts/telemetry/`.
- No real customers, factories, testimonials or field data exist. Demo fleet machines, alerts and timestamps are simulated and must be labelled.

## Product Principles
1. Never invent metrics: show only numbers read from the exported artifacts.
2. Simulated and trained outputs must be impossible to confuse; "Trained model" appears only when the API confirms it.
3. No real-world claims: always a demo on a synthetic benchmark, not a validated industrial safety system.
4. Explain with examples, not paragraphs: concrete machines and typical ranges help users enter correct readings.
5. Every number earns its place for both audiences: scannable for staff, verifiable for evaluators.

## Accessibility & Inclusion
WCAG AA contrast, full keyboard use, labelled inputs, reduced-motion support. Readable on a projector.
