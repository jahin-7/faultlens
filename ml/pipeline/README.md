# Training pipeline

The code that trained FaultLens's models. Each file is a plain-Python export of a notebook in
`../../notebooks/`, which is what actually ran on Kaggle; the code is the same, cell by cell.

| File | What it does |
|---|---|
| `ai4i_v1_baseline.py` | v1: loads AI4I 2020, stratified train/test split, baseline models |
| `ai4i_v2_features_cv.py` | v2: engineered physics features (power, temperature gap, strain), 5-fold CV model comparison |
| `ai4i_v3_ensemble_calibrated.py` | v3: tuned Random Forest + HistGradientBoosting soft-vote ensemble, Platt calibration, threshold choice, bootstrap 95% CIs, permutation importance. **This is the model the app serves** (`faultlens-0.3.0`). |
| `azure_telemetry_24h.py` | Second model: Microsoft Azure PdM hourly telemetry, predicts any component failure in the next 24 h with a chronological split |

All AI4I versions use the same held-out test set, so their results compare directly.

## Run

```bash
cd ml/pipeline
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python ai4i_v3_ensemble_calibrated.py
```

- AI4I data is fetched from the UCI repository (dataset 601). Offline, put `ai4i2020.csv`
  (a copy is in `../data/`) in this folder instead.
- The Azure script needs the five `PdM_*.csv` files from the Azure Predictive Maintenance dataset
  in this folder.
- Each run writes its model, metrics, charts and a zip to `./faultlens_training_output/`.
  The app reads the copies in `../artifacts/`.
