# FaultLens — Claude Code Master Prompt

> **Project:** FaultLens — AI-powered industrial machine health monitoring and predictive maintenance  
> **Current milestone:** Interactive prototype / demonstration mockup  
> **Final deadline:** Complete the real ML-backed project by **December 9, 2026** (December 10 is the hard outside date)  
> **Dataset:** UCI AI4I 2020 Predictive Maintenance Dataset  
> **Primary goal:** Build a polished, working interface now that demonstrates the end-to-end product experience, then connect it to a genuinely trained and evaluated ML model before the deadline.

---

## Instructions to Claude Code

Act as the senior full-stack engineer and applied-machine-learning engineer responsible for delivering this project. Work directly in the current project directory. Inspect the existing files before changing anything. If the directory is empty, scaffold the project. Do not merely give me code snippets or instructions: create the files, create a ready-to-upload Kaggle notebook that actually trains and evaluates the models, create the application, run all locally executable checks, fix errors, and leave the project in a runnable state. The user will execute the notebook in their Kaggle account and return the exported artifact ZIP; do not claim Kaggle training has completed until that artifact exists and has been inspected.

Do not stop after writing a plan. Implement the current milestone completely. Do not ask me to approve every small decision. Make sensible engineering decisions, record important assumptions in the README, and only ask a question when progress is genuinely blocked by missing information or a destructive action.

### Critical scope distinction

There are three linked deliverables, not a mockup-only project:

1. **By November 21:** Produce and execute a Kaggle-ready notebook that downloads the official UCI data, audits it, trains a dummy baseline plus at least three real ML classifiers, compares them, selects a model and operating threshold using validation data, evaluates the selected model on a held-out test set, and exports a model artifact plus verified metrics. Use CPU; a GPU is unnecessary for this small tabular dataset.
2. **Prototype:** Build a polished interactive web interface. It may use clearly labelled simulated fleet/demo telemetry while the real model is being trained, but it must keep the model-prediction service replaceable.
3. **By December 9:** Inspect the exported Kaggle artifact, connect the real trained pipeline through FastAPI, display verified metrics in Model Lab, test end-to-end behavior, and finish documentation/presentation.

The notebook must be designed to run in Kaggle and have a Colab fallback. The user must manually upload/run it in their notebook account; do not pretend Claude Code can run a Kaggle session. The UI must visibly label simulated fleet data and mock assessments. Once the real model artifact is integrated, clearly label model-generated outputs and show the model version. Never fabricate metrics, predictions, or training completion.

### Working rules

- First inspect the current directory, installed runtimes, package manager and available terminal commands.
- Prefer TypeScript and strict typing in the frontend.
- Use small, maintainable components. Avoid a giant single-file implementation.
- Do not add authentication, payment, cloud hosting, IoT hardware integration, database infrastructure, or unrelated features in this deadline-bound version.
- Do not fabricate model metrics, test results, real machine histories, or citations.
- All demo machines, events, timestamps and measurements must be identified as simulated sample data.
- Keep the ML/data pipeline separate from the UI so the simulated predictor can later be replaced with a real API call without rebuilding the application.
- Use environment variables for configuration. Include an `.env.example` if needed; never commit secrets.
- If a command fails, diagnose and fix the issue instead of silently skipping it.
- When finished, provide exact commands to start the app, the exact Kaggle notebook upload/run steps, the expected artifact ZIP path, and a short list of what is implemented versus what remains.

---

# Part A — Product definition

## 1. What FaultLens does

FaultLens is a machine-health monitoring and predictive-maintenance application. It presents operating measurements for industrial equipment and helps an operator inspect abnormal operating conditions, review a risk assessment, and decide whether maintenance attention may be needed.

The real ML version will use the UCI AI4I 2020 dataset to estimate whether a machine operating record is associated with a machine-failure label. The initial dataset is synthetic and row-based. It does **not** provide verified real-world warning lead times or remaining useful life. Therefore:

- Call the project a **machine-failure risk classification / predictive-maintenance prototype**.
- Do not claim remaining-useful-life prediction, time-to-failure prediction, or guaranteed advance warning.
- Explain in the final report that AI4I is a synthetic benchmark dataset and results may not generalize to actual factory machinery.
- Treat any future use in real industrial environments as requiring external validation on real operational data.

## 2. Main user journey

1. The user opens the dashboard and sees a simulated overview of monitored machines.
2. The user selects a machine and inspects its sensor measurements and recent sample events.
3. The user opens the machine simulator and changes operating measurements.
4. FaultLens updates a clearly labeled **simulated risk index** and displays a risk category, contributing conditions, and suggested inspection actions.
5. The user opens Alerts to review sample warnings and inspect the condition that triggered each warning.
6. In the completed version, the same screens call the trained ML model through the prediction API instead of the simulated scoring module.

## 3. Target audience

Factory supervisors, maintenance technicians, industrial engineering students, and evaluators viewing a university project demonstration. The interface should look like a credible industrial SaaS product, not a generic admin template.

---

# Part B — Build the interactive prototype first

## 4. Required stack for the prototype

Use the following unless the existing repository already has a coherent equivalent:

- **Frontend:** React + TypeScript + Vite.
- **Styling:** Tailwind CSS with a small set of reusable UI components and custom CSS where needed.
- **Charts:** Recharts.
- **Icons:** lucide-react.
- **Routing:** React Router.
- **State:** React state and context only where needed; do not add a heavyweight state library.
- **Prototype data:** Local TypeScript data files and a deterministic simulated predictor.
- **Future ML backend:** Python + FastAPI + scikit-learn. Do not implement the full backend in the prototype milestone unless the frontend is already finished.

Use compatible stable package versions available in the environment. Do not blindly copy outdated setup commands. Check the installed Node.js and npm versions first.

## 5. Visual direction

Create a polished dark industrial monitoring interface.

### Visual language

- Background: deep charcoal / blue-black, such as `#0B1018` or a close equivalent.
- Sidebar and elevated panels: slightly lighter navy-charcoal.
- Primary text: soft white.
- Secondary text: cool grey.
- Accent: restrained amber/orange for warnings and actions.
- Teal/cyan: neutral telemetry and healthy status.
- Red: critical conditions only.
- Use subtle borders, soft shadows, clear spacing, restrained gradients, and readable chart labels.
- Use consistent border radii and typography.
- Avoid excessive glassmorphism, neon effects, huge gradients, emoji icons, and clutter.
- Design for desktop first but make the layout responsive for tablets and mobile.

### Application shell

- Persistent left sidebar on desktop with FaultLens wordmark and a simple industrial/sensor icon.
- Top bar with current page title, **PROTOTYPE MODE** label, notification indicator, and a small demo-user avatar or initials (no authentication).
- Main content area with consistent max width and spacing.
- On smaller screens, convert the sidebar to a usable collapsible/mobile navigation.

### Navigation

Implement the following working pages:

1. **Overview** — dashboard landing page.
2. **Machines** — searchable machine list and machine details.
3. **Simulator** — interactive sensor input and risk demonstration.
4. **Alerts** — sample alert feed with severity filters.
5. **Model Lab** — before the Kaggle artifact is imported, show “Training results pending — run the included Kaggle notebook.” After import, show only metrics read from the real exported evaluation metadata. Do not invent metrics.

Every navigation item must work. No dead buttons, fake links, or nonfunctional controls.

## 6. Overview dashboard requirements

Build a dashboard with:

### Header
- Title: `Operations overview`
- Supporting text: `Monitor equipment conditions and investigate potential maintenance risks.`
- Visible `PROTOTYPE MODE` / `SIMULATED DATA` badge.
- A small “Demo data” or “Sample environment” caption.

### Summary cards
Use plausible but clearly simulated values, for example:
- Monitored machines: 6
- Healthy: 3
- Needs attention: 2
- Critical: 1

Make sure totals are internally consistent. Include small secondary labels such as “sample fleet” rather than pretending they are live production metrics.

### Main dashboard panels
- **Fleet condition:** donut or stacked chart showing the distribution of the six demo machines.
- **Machine risk overview:** compact horizontal bar/list showing each demo machine and its simulated risk index.
- **Sensor activity:** line chart with simulated temperature or vibration-like trend data. Do not imply vibration is a real AI4I feature; label it as an illustrative demo-only signal if included. Better to plot air temperature, process temperature, RPM, torque, or tool wear.
- **Recent alerts:** latest 3–5 sample events with severity, machine, short description, and sample time.
- **Maintenance queue:** a short list of suggested inspections derived from demo rules.

All dashboard charts must render with local demo data and have useful empty/loading states where appropriate.

## 7. Machines page requirements

- Search by machine ID/name.
- Filter by health status: All, Healthy, Attention, Critical.
- Show a clean table or responsive cards with:
  - Machine ID (e.g. `MCH-001`)
  - Machine type / line
  - Status
  - Simulated risk index
  - Air temperature
  - Process temperature
  - Rotational speed
  - Torque
  - Tool wear
- Selecting a machine opens a detail panel or detail route.
- Detail view includes:
  - machine summary and status;
  - sensor measurement cards with units;
  - a trend chart from demo history;
  - simulated risk index and its label;
  - “Conditions to inspect” list;
  - suggested maintenance action;
  - clear prototype/simulated-data label.

Use the actual measurement names and units from the AI4I dataset:
- Air temperature (K)
- Process temperature (K)
- Rotational speed (rpm)
- Torque (Nm)
- Tool wear (min)
- Product type (L, M, H)

Do not add fictional sensor columns to the model feature list. The UI may have illustrative extra demo signals only if they are clearly identified as not part of the current dataset/model.

## 8. Simulator page requirements

This is the main demonstration page. Make it polished and genuinely interactive.

Create a form or control panel for:
- Product type: L / M / H
- Air temperature (K)
- Process temperature (K)
- Rotational speed (rpm)
- Torque (Nm)
- Tool wear (min)

Use sensible ranges based on the dataset. Show each input's unit and a short helper description. Use sliders plus numeric inputs where practical so a presenter can quickly change values.

When the user changes an input, update the demo assessment immediately or via an explicit `Run assessment` button.

### Prototype assessment output
Use a file named something explicit such as `mockPredictor.ts`. Generate a deterministic **simulated risk index from 0–100**, not a statistically calibrated failure probability. The score should respond consistently to changed inputs using documented illustrative heuristics. The assessment response should include:

- `riskIndex` (0–100)
- `riskLevel` (`Low`, `Moderate`, `High`, `Critical`)
- `headline`
- `contributingConditions`: list of condition labels and short reasons
- `suggestedActions`: short maintenance/inspection suggestions
- `isSimulation: true`

Suggested presentation thresholds (adjust only if needed for a coherent UI):
- 0–24: Low
- 25–49: Moderate
- 50–74: High
- 75–100: Critical

These thresholds are for the visual demo only. They are not trained or validated decision thresholds.

Possible illustrative heuristics:
- high tool wear increases the demo score;
- unusually high torque increases the demo score;
- unusually low rotational speed can increase the demo score;
- a small temperature difference between process and air temperature can increase the demo score;
- combinations of these conditions can add a modest interaction penalty.

Keep all heuristic thresholds and weights in one place with comments. Clamp the final score to 0–100. Add unit tests for the deterministic mock function if a test setup is included.

### Critical wording
The output card must say something such as:

`Simulated assessment — illustrative rules only. No trained ML model is connected yet.`

Do not use wording like “the AI detected a 92% chance of failure” in prototype mode. Use “simulated risk index: 92/100” instead.

### Demo presets
Add buttons for a few reproducible scenarios:
- Normal operating condition
- High tool wear
- High torque / low RPM
- Temperature-difference concern

Selecting a preset must populate the controls and update the simulated assessment. Make sure the presets are plausible and clearly illustrative.

## 9. Alerts page requirements

- Provide a list of 6–10 simulated sample alerts.
- Severity filters: All, Critical, High, Moderate, Low.
- Each alert shows machine ID, condition, severity, short explanation and sample timestamp.
- Clicking an alert opens the related machine detail or simulator with the corresponding sample inputs.
- Add a visible `Sample alerts — not connected to real equipment` label.
- Do not create notifications that imply a real operator was contacted.

## 10. Model Lab page requirements

This page should look intentional, not broken or empty.

Show a “Model training is the next milestone” status and an explanation of what will be added:
- dataset profile and class distribution;
- preprocessing pipeline;
- baseline and candidate model comparison;
- precision, recall, F1, PR-AUC and ROC-AUC;
- confusion matrix;
- selected decision threshold;
- feature importance / explainability;
- model version and training date.

Use placeholder skeletons or “Not available in prototype mode” text. **Do not make up metric numbers or charts.**

## 11. Prototype data and code organization

Use a modular structure similar to this (adapt to the Vite project as needed):

```text
faultlens/
├── public/
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   └── router.tsx
│   ├── components/
│   │   ├── layout/
│   │   ├── charts/
│   │   ├── cards/
│   │   └── ui/
│   ├── features/
│   │   ├── overview/
│   │   ├── machines/
│   │   ├── simulator/
│   │   ├── alerts/
│   │   └── model-lab/
│   ├── data/
│   │   ├── demoMachines.ts
│   │   ├── demoAlerts.ts
│   │   └── demoHistory.ts
│   ├── services/
│   │   ├── predictionService.ts
│   │   └── mockPredictor.ts
│   ├── types/
│   │   └── index.ts
│   ├── lib/
│   ├── App.tsx
│   └── main.tsx
├── docs/
│   ├── PROJECT_SCOPE.md
│   └── MODEL_PLAN.md
├── .env.example
├── README.md
└── package.json
```

Create a typed prediction interface that can later have two implementations:
- `MockPredictionService` for the prototype;
- `ApiPredictionService` for the trained-model API.

Select the service through a simple environment variable or a clean configuration setting. The default for this first milestone must be mock mode. Avoid making the UI import `mockPredictor.ts` directly from many components; route all prediction requests through the service interface.

## 12. Prototype acceptance criteria

Do not call the prototype complete until all of these are true:

- [ ] The project installs and starts using documented commands.
- [ ] Overview, Machines, Simulator, Alerts and Model Lab routes all work.
- [ ] Layout is visually consistent and responsive.
- [ ] Dashboard cards, charts and demo lists render without console errors.
- [ ] Machine search and status filters work.
- [ ] Selecting a machine opens its detail view.
- [ ] Simulator controls update the simulated risk index and explanations.
- [ ] Scenario preset buttons work.
- [ ] Alerts filters work and alerts link to relevant machine details.
- [ ] Every simulated view has a visible prototype/demo-data disclaimer.
- [ ] No fake ML performance metrics are shown.
- [ ] There are no dead buttons, broken routes, placeholder lorem ipsum, or obvious layout defects.
- [ ] README includes installation and run instructions.
- [ ] `npm run build` succeeds.

When the criteria pass, stop expanding the prototype with new features. Summarize the result and move to the final-ML roadmap below.

---

# Part C — Train the real ML models in Kaggle by November 21

This part is urgent and must be prepared before polishing the frontend. Create the notebook first, then the user will upload and execute it in Kaggle tomorrow. Keep the notebook CPU-only because the dataset is tiny and the candidate models are scikit-learn tabular classifiers. Continue to the API and frontend integration after the exported artifacts are available.

## 12A. Hosted notebook choice and execution workflow

**Use Kaggle Notebooks as the default.** This task is ordinary tabular classification on 10,000 rows and a roughly 510 KB CSV; scikit-learn CPU training is sufficient. Do not enable a GPU. Kaggle's published notebook documentation describes CPU sessions with 4 CPU cores and 30 GB RAM, up to 12 hours per CPU/GPU session, and 20 GB of saved working disk. Those resources are far beyond what this experiment needs. See <https://www.kaggle.com/docs/notebooks>. Kaggle notes that GPUs do not accelerate most scikit-learn workflows: <https://www.kaggle.com/docs/efficient-gpu-usage>.

**Colab is the fallback**, not the default. It supports notebook uploads and free compute, but Google states that free-tier resource availability and usage limits fluctuate and are not guaranteed: <https://research.google.com/colaboratory/faq.html>. The same `.ipynb` must work in Colab without code changes, using `/content` instead of `/kaggle/working` when necessary.

### Notebook files to create

Create:
- `notebooks/faultlens_kaggle_training.ipynb` — self-contained notebook, readable Markdown explanations, executable cells, fixed seed, audit, training, validation threshold selection, held-out evaluation, plots, model export and ZIP packaging.
- `ml/requirements-notebook.txt` — minimal notebook dependencies.
- `docs/KAGGLE_TRAINING_RUNBOOK.md` — exact click-by-click Kaggle steps and Colab fallback.

The notebook must:
1. Install/import `ucimlrepo`, pandas, NumPy, scikit-learn, matplotlib, seaborn, joblib and standard-library modules.
2. Download dataset ID 601 from UCI via `ucimlrepo.fetch_ucirepo(id=601)`. Include a fallback that locates an uploaded `ai4i2020.csv` under `/kaggle/input`, `/content`, or the notebook working directory if UCI download is unavailable. Never silently use an unverified third-party copy.
3. Print the source, shape, columns, target balance, missing values, duplicates and feature ranges.
4. Train and compare a `DummyClassifier` baseline, balanced Logistic Regression, balanced Random Forest and balanced Extra Trees. All must be real fitted scikit-learn pipelines.
5. Use a reproducible stratified 70% train / 15% validation / 15% test split. Fit preprocessing only on training rows. Use validation data for model selection and threshold selection. Do not tune on the held-out test set.
6. Select the candidate model by validation Average Precision (PR-AUC). For the selected model, choose a decision threshold on validation data using F2-score, then freeze both model and threshold before the test evaluation. Report the precision/recall trade-off.
7. Evaluate the selected model once on the held-out test set and save precision, recall, F1, F2, Average Precision, ROC-AUC, confusion matrix and classification report. Also save a validation comparison table for all candidates.
8. Save `faultlens_model.joblib`, `metadata.json`, `model_comparison.csv`, `evaluation.json`, plots and a README into an output folder. Package everything as `faultlens_training_artifacts.zip`.
9. Display the ZIP path and a clickable notebook download link at the end. Kaggle users should download the ZIP from the notebook Output/Files panel; Colab users should download it from the runtime.
10. Be restart-safe and idempotent: rerunning all cells from the top should recreate the output folder and artifacts without depending on notebook state from an earlier run.

The notebook should be self-contained and should not require a GPU, PyTorch, TensorFlow, external API key, paid service, or private credentials. Keep the model fit durations short. Print clear progress messages and fail with actionable error messages if the dataset cannot be retrieved.

### What the user does tomorrow

1. Open <https://www.kaggle.com/code> and create a new Notebook.
2. Upload `notebooks/faultlens_kaggle_training.ipynb` using the notebook editor's Import/Upload option, or upload the notebook from the Kaggle notebook creation screen.
3. In Notebook Settings, leave Accelerator set to **None** (CPU). Turn Internet on if the account/session exposes that setting so `ucimlrepo` can retrieve the official UCI dataset.
4. Run all cells from top to bottom. Confirm the notebook prints the dataset shape, class counts, candidate validation results, selected model, selected threshold and held-out test metrics.
5. Download `faultlens_training_artifacts.zip` from the notebook's output files.
6. Extract it into the project at `ml/artifacts/` and `ml/reports/` as described in the runbook. Then ask Claude Code to inspect the files and implement the API/frontend integration.

If internet is unavailable in Kaggle, download the official `ai4i2020.csv` from <https://archive.ics.uci.edu/dataset/601/ai4i> on the user's computer, add it as a private Kaggle notebook input, and rerun the notebook using its CSV fallback. Colab can be used with the same notebook if Kaggle is unavailable; set Runtime type to CPU (no accelerator).

## 13. Dataset source and facts

Use the official UCI repository:

- Dataset name: **AI4I 2020 Predictive Maintenance Dataset**
- Official page: <https://archive.ics.uci.edu/dataset/601/ai4i>
- Official CSV file: `ai4i2020.csv` (approximately 510 KB)
- Observations: 10,000
- Dataset columns: identifier, product identifier, product type, five operating measurements, machine-failure target and five failure-mode labels.
- The dataset is explicitly synthetic and intended to reflect predictive-maintenance data; it is not a real industrial plant history.

The CSV may use `UDI` or `UID` for the row identifier depending on the version/representation. Make the loader robust to this naming difference. Inspect the downloaded header before preprocessing.

Expected columns in the common CSV:

```text
UDI
Product ID
Type
Air temperature [K]
Process temperature [K]
Rotational speed [rpm]
Torque [Nm]
Tool wear [min]
Machine failure
TWF
HDF
PWF
OSF
RNF
```

## 14. Dataset download and audit

Create reproducible scripts. Prefer direct download from the official UCI dataset page or `ucimlrepo` if the official retrieval works in the environment. Do not silently fall back to a random third-party copy. If download through `ucimlrepo` fails, document the issue and use the official repository's provided download link.

Suggested structure:

```text
ml/
├── data/
│   ├── raw/
│   └── processed/
├── artifacts/
├── reports/
├── src/
│   ├── download_data.py
│   ├── audit_data.py
│   ├── preprocess.py
│   ├── train.py
│   ├── evaluate.py
│   └── predict.py
├── requirements.txt
└── README.md
```

Audit requirements:
- print file path, shape, columns, dtypes and sample rows;
- inspect missing values and duplicate rows;
- inspect target distribution and positive rate;
- inspect each failure-mode label distribution;
- inspect numeric feature ranges and summary statistics;
- save a concise audit report and class-distribution plot;
- record the dataset source and retrieval date.

## 15. Prevent target leakage

This is a critical requirement.

The primary target is `Machine failure`.

Use the following six predictor fields:
- `Type`
- `Air temperature [K]`
- `Process temperature [K]`
- `Rotational speed [rpm]`
- `Torque [Nm]`
- `Tool wear [min]`

Drop identifiers such as `UDI`/`UID` and `Product ID` from the predictors.

**Never use `TWF`, `HDF`, `PWF`, `OSF`, or `RNF` as input features when predicting `Machine failure`.** They are failure-mode labels and would leak information about the target. They may be used separately for exploratory failure-mode analysis or a clearly separated future multi-label experiment, but not as features in the primary binary model.

Add automated assertions that the target and failure-mode columns do not appear in `X`.

## 16. Correct evaluation for imbalanced classification

The positive failure class is rare (roughly 3.4% in the commonly distributed dataset), so accuracy alone is misleading. The evaluation must emphasize minority-class performance.

Required split and evaluation protocol:
- Use a reproducible random seed, e.g. `42`.
- Create a stratified train/test split (e.g. 80/20).
- Fit preprocessing only on training data using a scikit-learn `Pipeline` / `ColumnTransformer` to avoid leakage.
- Perform model selection and threshold selection only on training/validation data; do not tune using the held-out test set.
- Preserve the test set for final evaluation.
- Report the selected decision threshold and explain why it was selected.

At minimum train and compare:
1. `DummyClassifier` baseline.
2. Logistic Regression with suitable class weighting and scaled numeric features.
3. Random Forest with class weighting.
4. HistGradientBoosting or another scikit-learn gradient-boosting candidate.

Optional: CatBoost or XGBoost only if installation and time permit. Do not make the project dependent on an optional library.

Required metrics:
- Precision
- Recall
- F1-score
- PR-AUC / Average Precision
- ROC-AUC
- Confusion matrix
- Per-class precision/recall/F1

Also report:
- class distribution;
- selected threshold;
- false positives and false negatives;
- cross-validation or validation results used for selection;
- final holdout test results.

Do not report accuracy as the headline result. Do not claim a model is better unless the held-out evaluation supports it. Include a baseline row in the comparison table.

Threshold selection should reflect the use case. A maintenance screening tool may prefer recall over precision, but explain the trade-off and show the number of false alerts that results. Do not choose an arbitrary threshold just to maximize a single metric without discussion.

## 17. Explainability

For the final model:
- begin with permutation importance on held-out data or another defensible model-agnostic approach;
- optionally add SHAP if it installs and works reliably;
- show global feature importance in Model Lab;
- show per-prediction contributing features only if the chosen explanation method genuinely supports that output;
- clearly distinguish explanation from causation.

Do not generate fabricated “reasons” from a language model. Explanations must be derived from the trained model or explicitly labelled as heuristic rules.

## 18. Save the trained model safely

- Save the fitted preprocessing + classifier pipeline as one artifact, e.g. `ml/artifacts/faultlens_model.joblib`.
- Save metadata separately, including feature order, model name, training date, dataset source, random seed, selected threshold and evaluation metrics.
- Record the scikit-learn version.
- Add a model version string.
- Validate incoming feature names, data types, ranges and missing values before prediction.
- Never load arbitrary user-supplied pickle/joblib files.
- Do not commit large data files or model binaries to Git unless explicitly needed; add suitable `.gitignore` entries.

## 19. Python prediction API

Add a FastAPI service under a separate `backend/` directory.

Suggested endpoints:

- `GET /health` — health status and whether a trained model is loaded.
- `GET /model/info` — model version and whether the service is in real-ML or mock mode.
- `POST /predict` — receive the six valid model features and return the predicted class, score, selected threshold, model version and explanation fields where available.
- `POST /predict/batch` — optional batch prediction for a small list of records.

Example request contract:

```json
{
  "type": "M",
  "air_temperature_k": 300.0,
  "process_temperature_k": 310.0,
  "rotational_speed_rpm": 1500,
  "torque_nm": 40.0,
  "tool_wear_min": 100
}
```

Example response contract (actual values must come from the trained artifact):

```json
{
  "prediction": 0,
  "risk_score": 0.12,
  "risk_level": "low",
  "threshold": 0.35,
  "model_version": "faultlens-1.0.0",
  "mode": "trained_model",
  "explanations": []
}
```

The response risk score must be based on the model's predicted probability or a clearly documented score transformation. Do not reuse the mock heuristic score and label it as model output.

Add input validation, useful error responses, CORS restricted to the local frontend origin during development, and tests for the API contract.

## 20. Frontend integration

Implement `ApiPredictionService` using the typed interface created in the prototype. Configure API base URL through an environment variable such as `VITE_API_BASE_URL`.

Required behavior:
- prototype mock mode remains available for UI demos;
- real-model mode calls FastAPI;
- show a clear connection/model status;
- show loading and API error states;
- show the model version on actual predictions;
- show “Trained model” only when the API confirms `mode: trained_model`;
- never silently fall back to mock output while labelling the result as a real model prediction.

Add a clearly visible mode indicator: `Prototype / simulated` or `Trained model`.

## 21. Final model dashboard

Replace the Model Lab placeholder with verified results from saved evaluation metadata:
- dataset rows and feature count;
- target class balance;
- candidate model comparison;
- precision, recall, F1, PR-AUC and ROC-AUC;
- confusion matrix;
- threshold selection explanation;
- global feature importance;
- model version and training timestamp.

Only load and display saved values generated by the actual evaluation script. Do not hardcode example metrics.

---

# Part D — Quality, testing and final delivery

## 22. Testing requirements

Frontend:
- verify all routes render;
- test simulator preset and input interactions;
- test filters and machine navigation;
- test mock/real mode labels;
- test loading and backend-unavailable behavior;
- run lint/type checks and production build.

ML:
- test dataset loader against the actual CSV header;
- test preprocessing output and feature order;
- test no target leakage;
- test that the train/test split is stratified;
- test that the pipeline can save and reload;
- test prediction output shape and valid probability range;
- test API request validation;
- test API response schema.

Add small automated tests where practical. Do not mark tests as passing unless they were actually run.

## 23. Final documentation

Create/update:

- `README.md` — overview, screenshots placeholder, setup, run commands, project structure, prototype versus trained mode, limitations.
- `docs/PROJECT_SCOPE.md` — problem statement, objectives, users, scope, exclusions.
- `docs/DATASET_CARD.md` — source, synthetic-data limitation, features, target, class imbalance, known risks.
- `docs/MODEL_CARD.md` — model, split, seed, metrics, threshold, limitations, intended use and prohibited claims.
- `docs/EXPERIMENTS.md` — baseline comparison, experiment protocol, results, interpretation and error analysis.
- `docs/DEMO_SCRIPT.md` — 3–5 minute demonstration sequence.

Include dataset citation:

> Matzka, S. (2020). AI4I 2020 Predictive Maintenance Dataset. UCI Machine Learning Repository. DOI: 10.24432/C5HS5C.

Verify the citation details against the official UCI record before final submission.

## 24. Schedule and priority order

The project must have a genuinely trained and evaluated model by **November 21, 2026**. The integrated project must be finished by **December 9, 2026**, leaving December 10 as a buffer.

| Target date | Deliverable |
|---|---|
| Nov 20 | Claude Code creates the Kaggle/Colab notebook, runbook, frontend prototype and local checks |
| Nov 21 | User runs the notebook in Kaggle CPU; trains and compares real models; downloads the model/evaluation ZIP |
| Nov 22 | Inspect artifact ZIP, verify metadata/metrics, place artifacts in the project and rerun predictions locally |
| Nov 23–24 | Implement FastAPI model service and API tests; validate real model input/output contract |
| Nov 25–26 | Connect the frontend simulator to the actual model; preserve a separately labelled demo mode |
| Nov 27–29 | Add explainability, Model Lab charts and error analysis based on actual outputs |
| Nov 30–Dec 3 | Improve UI, add edge-case tests, robustness checks and reproducibility checks |
| Dec 4–6 | Complete README, dataset card, model card, experiment report and demo script |
| Dec 7–8 | Re-run the full notebook from a clean session and verify the artifact/API/frontend workflow |
| Dec 9 | Final demo rehearsal, fixes and submission freeze |
| Dec 10 | Buffer only; no essential feature should depend on this date |

If time becomes tight, cut optional SHAP plots, batch prediction and decorative UI features before cutting the valid held-out evaluation, target-leakage prevention, model artifact export, working API integration or documentation.

## 25. Final acceptance criteria

The completed project is ready only when:

- [ ] The frontend starts and runs reliably.
- [ ] The official dataset source is documented and the raw data can be downloaded/rebuilt.
- [ ] No failure-mode label leaks into the primary model inputs.
- [ ] At least three meaningful models plus a dummy baseline are compared, unless a documented technical blocker prevents this.
- [ ] Metrics include precision, recall, F1, PR-AUC, ROC-AUC and a confusion matrix.
- [ ] Results are from an untouched held-out test set.
- [ ] Model artifact and metadata can be reloaded.
- [ ] FastAPI returns predictions from the trained pipeline.
- [ ] The frontend displays actual API predictions and model version.
- [ ] Simulated and trained-model modes are impossible to confuse.
- [ ] Model Lab displays only verified metrics.
- [ ] Dataset and model limitations are documented.
- [ ] Frontend and backend tests/build checks pass.
- [ ] README provides exact setup and run commands.
- [ ] A short project demo can be completed without editing code during the presentation.

---

# Part E — What to do immediately in this Claude Code session

Start now. The model must be ready for the user to train in Kaggle tomorrow. Do not postpone model training to a later milestone.

1. Inspect the current directory, runtimes and package manager. Preserve any existing work.
2. Create `notebooks/faultlens_kaggle_training.ipynb` as a self-contained Kaggle-first / Colab-compatible notebook following Section 12A and Parts C/D. The notebook must actually train the candidate classifiers and export a model artifact ZIP when the user runs it.
3. Create `docs/KAGGLE_TRAINING_RUNBOOK.md` with exact upload, CPU, Internet, Run All, artifact download and local extraction steps.
4. Create the React + TypeScript + Vite application and implement Overview, Machines, machine detail, Simulator, Alerts and Model Lab. Use clearly labelled demo fleet/sensor data and a deterministic mock prediction mode until the trained artifact is imported.
5. Implement the typed prediction-service interface so mock mode can later be replaced by FastAPI without rewriting the pages.
6. Implement the FastAPI backend scaffold and API contract, but do not fabricate a trained model or metrics. Real model loading must show a clear “artifact not imported” state until `faultlens_model.joblib` and its metadata exist.
7. Run locally executable tests, lint/type checks and the production build. Do not claim the Kaggle notebook was executed; the user has to run it in Kaggle.
8. Verify the `.ipynb` is valid JSON/notebook format and ensure all cells are self-contained and restart-safe.
9. Provide the exact Kaggle URL, notebook filename, expected artifact ZIP name, and exact next steps after the user downloads the ZIP.

At the end, report:
- files/pages created;
- how to start the frontend and backend;
- test/build results that were actually run;
- the exact Kaggle notebook steps for November 21;
- expected exported artifact names and where to place them;
- what is simulated versus genuinely trained;
- the next integration task once the user provides the artifact ZIP.

**Begin by inspecting the project directory. Build the training notebook first, then implement the prototype and verify the local application.**
