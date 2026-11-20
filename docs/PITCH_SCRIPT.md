# FaultLens: what to say to faculty

A talk track for the 15-slide deck, a live-demo script, and answers to likely questions. Every number here comes from `ml/artifacts/ai4i/evaluation.json`, `metadata.json` or the telemetry evaluation the app serves, so they match what the Model Lab page shows.

Target length: about 10 minutes of slides, 4 minutes of demo, then questions.

---

## The one-sentence pitch

> FaultLens takes six readings an operator already records and turns them into a calibrated failure probability and a clear decision, inspect or leave it, and it reports honestly where it works and where it can't.

If you only remember three numbers: **43 of 51** failures caught, **4** false alarms on 1,449 healthy machines, decision line at **48.2%**.

---

## Slide by slide

**1. Cover (30 s)**
"FaultLens predicts machine failure from six everyday readings. The ring shows the real result: it caught 84.3% of failures on 1,500 machines it had never seen."

**2. The problem (45 s)**
"Maintenance on a fixed calendar is either too early, so good tools are thrown away, or too late, so the machine has already stopped. Most machines already log temperature, speed, torque and tool wear. Our question: are those readings enough to tell you which machine to check first?"
Don't quote industry downtime statistics; we didn't measure any.

**3. How it works (45 s)**
"Six inputs: product quality type, air and process temperature, rotational speed, torque and tool wear. The model is an ensemble of a random forest and gradient boosting. It outputs a calibrated probability, so 30% behaves like 30% across many machines. Above 48.2% we say inspect."

**4. The data (1 min)**
"We used UCI's AI4I 2020 dataset: 10,000 rows, 339 failures, so 3.39%. It's synthetic, and that is useful: its failure rules are documented, so we can check the model learned sensible things. Because failures are rare, a model that always says 'fine' would be 96.6% accurate and useless. That's why we report precision, recall and PR-AUC."
Point at the table: heat, power and overstrain are rules on the readings; tool wear and random failures are random by design.

**5. Method (1 min)**
"We built three versions against one test set of 1,500 rows that we set aside before any modelling. v1 is a random forest on raw readings. v2 adds features from the physics: temperature gap, mechanical power, and wear times torque. v3 tunes and combines two models and calibrates the probabilities with Platt scaling. The decision line was chosen by maximising F2 on out-of-fold development predictions, never on the test set."

**6. Results (1 min)**
"On the held-out test: 43 of 51 failures caught and 4 false alarms. Precision 0.915: when it says inspect, it's right about 9 times in 10. Recall 0.843. PR-AUC 0.903. With only 51 test failures, the uncertainty is real, so we report 95% intervals from 2,000 bootstrap resamples: recall could be anywhere from 0.73 to 0.94."

**7. Versions (45 s)**
"This chart is the project in one picture. v1 already caught 43 failures but raised 66 false alarms. The physics features cut that to 4. v3 didn't catch more; it's live because its probabilities are calibrated. The Brier score went from 0.0089 to 0.0070."
Be honest: v2 caught 44, v3 caught 43; that difference is noise.

**8. Failure modes (45 s)**
"It catches all 18 heat failures, all 15 overstrain failures and 12 of 13 power failures. It catches 1 of 8 tool-wear failures and neither random failure, because in this dataset those are random by design. No reading can predict them, and we say so."

**9. Drivers (30 s)**
"Shuffling torque or speed hurts the model most, which matches the dataset: those two make up power and strain. This is permutation importance. It shows what the model relies on, not what causes failure."

**10. A perfect score is a question (15 s)**
"We also trained a second model on a much larger time-series dataset, and it scored almost perfectly. We didn't celebrate. We investigated."

**11. Telemetry (1 min)**
"Microsoft's Azure predictive-maintenance data: 100 machines, hourly, predicting a failure in the next 24 hours, split by time with a 24-hour gap so there's no leakage. It caught all 111 failure events, PR-AUC 0.999. Then we removed feature groups. Sensors alone score 0.25. Error logs alone score 0.69. The generator writes error events just before failures, so the task is easier than real life. We report it as an upper bound and keep the AI4I model as the main one."

**12. The product (1 min)**
"It's a working app, not just a notebook. You drag a reading and the score updates. The strip under each slider is the model's risk across that reading's range. For a flagged machine it suggests the smallest single change that brings it under the line, computed from the model, not from rules we wrote. CSV upload handles 10,000 rows, and the assistant answers from the model's own evaluation files."

**13. How it's built (30 s)**
"One source of truth: the Kaggle notebook exports the model and its evaluation, a FastAPI backend serves them, and a Next.js frontend shows them. The assistant's API key never reaches the browser, passwords are hashed, and it runs over HTTPS. There are 28 backend tests and 7 frontend tests."

**14. Limits and next steps (45 s)**
"The biggest limit is synthetic data: the method transfers, the numbers don't. Next steps: real data from a workshop, readings over time instead of single snapshots, drift monitoring, and per-user workspaces that start empty."

**15. Demo**
Switch to the browser.

---

## Live demo script (about 4 minutes)

Before the session:
- Start the backend: `cd backend && .venv/bin/uvicorn app.main:app --port 8000`
- Start the frontend: `cd frontend && npm run dev:https`
- Open https://localhost:3000 and accept the certificate warning once.
- Keep the `samples/` folder open in Finder for dragging.
- Pick a theme. Dark looks best on a projector.

Steps:
1. **Overview.** "Six sample machines, ranked by risk. One needs inspection: 96.8%." Say clearly that the fleet is simulated; the probabilities come from the trained model.
2. **Analyze data → Hardened-steel cut.** It shows 96.8%. "Torque 72 Nm at 1,280 rpm is about 9.65 kW, over the dataset's 9 kW power limit." Tap the suggestion that lowers torque to 65.8 Nm. The ring drops to 0.7%. Press **Pin to compare** first if you want the before/after card.
3. **Drag a slider** (tool wear) and point at the strip turning from grey to red: "that's where the model's risk crosses the line."
4. **Upload CSV.** Drag `samples/1_steady_plant_10k.csv` (1.5% flagged), then `3_hot_overloaded_line_10k.csv` (19.3% flagged). The risk chart shifts right. Point out the 12 rows that weren't scored: bad input is reported, not silently dropped. Click **What-if** on a flagged row to open it live.
5. **Model Lab.** "These are the same numbers as the slides, read from the evaluation files."
6. **Ask FaultLens.** Ask "Is 84% recall good?" It answers with context and cites the evaluation file. If it says busy, wait a few seconds; the free tier has a per-minute limit.

If something breaks: the deck holds every result, so finish on the slides.

---

## Likely questions and good answers

**Why not just use accuracy?**
Only 3.39% of rows fail. Always saying "fine" scores 96.6% accuracy and catches nothing. Precision, recall and PR-AUC show performance on the failures.

**Is the data real?**
No. AI4I 2020 is a synthetic benchmark from UCI. That's why we present it as a method demonstration, and why the documented rules let us check the model behaves sensibly.

**How do you know you didn't overfit or leak?**
The 1,500-row test set was split off first and used once per version. Model choice and the threshold used 5-fold cross-validation on development data. For telemetry, the split is by time with a 24-hour gap.

**Why 48.2% and not 50%?**
It was chosen to maximise F2 on out-of-fold development predictions. F2 weights recall over precision, because missing a failure costs more than an extra inspection.

**Why did you pick v3 if v2 caught one more failure?**
One failure out of 51 is inside the confidence interval. v3's probabilities are calibrated, and a product that shows a percentage needs that.

**Why does it miss tool-wear failures?**
The generator makes them happen at a random wear time between 200 and 240 minutes. Tool wear goes up steadily, so no single reading tells you which minute it will fail.

**Is 99.9% on the telemetry model real?**
It's real on that dataset, but the ablation shows the generator plants error events before failures. We present it as an upper bound.

**What does the assistant do, and can it make things up?**
It's a hosted open model (gpt-oss-120b via Groq) given a compact summary of the evaluation files and one tool: run our model on a machine. It's told to answer only from those files and to say when it has no data. We tested it: asked about a factory that doesn't exist, it refused.

**Are the what-if suggestions maintenance advice?**
No. They show how the model responds when one reading changes and the others stay fixed. The app labels them that way.

**Could this work in a real factory?**
The pipeline would. It would need real labelled data, readings over time, and validation on that site before anyone trusts the numbers.

**What would you do with more time?**
Real data, time-series features, drift monitoring and retraining, and per-user workspaces.

---

## Words to avoid

- Don't say "accurate" for the main result. Say "caught 43 of 51 failures".
- Don't say the model "knows why" a machine fails. Say "the model relies on torque and speed".
- Don't present the telemetry 0.999 as an achievement on its own. Always add "upper bound".
- Don't call the demo fleet real machines. Say "simulated fleet, real model".

---

## Files to have ready

| What | Where |
| --- | --- |
| Pitch deck | https://claude.ai/artifact/Q1VdASM1BF4VwWqhDR3hsy (can be downloaded as PDF or PowerPoint) |
| Code | https://github.com/jahin-7/faultlens (private) |
| Demo CSVs | `samples/` (see `samples/README.md`) |
| Kaggle notebooks | `notebooks/` |
| Evaluation files | `ml/artifacts/ai4i/` |
