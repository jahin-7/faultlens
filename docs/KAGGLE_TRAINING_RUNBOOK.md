# FaultLens — Kaggle Training Runbook

**Target:** Train and evaluate the first real FaultLens ML model on November 21, 2026.

## Why Kaggle CPU

The UCI AI4I dataset has 10,000 records and its CSV is about 510 KB. The notebook trains scikit-learn classifiers on tabular data, so a GPU is not needed. Kaggle is the default because its notebook documentation publishes CPU resource specifications and session limits. Google Colab is the fallback; free resource availability can vary.

## Before opening Kaggle

Have this file ready:

- `faultlens_kaggle_training.ipynb`

Dataset source:

- https://archive.ics.uci.edu/dataset/601/ai4i

The notebook first tries the official UCI `ucimlrepo` fetch path. If internet access is unavailable, download the official `ai4i2020.csv` and add it as a Kaggle notebook input.

## Kaggle steps

1. Open https://www.kaggle.com/code.
2. Create a new notebook, then use the notebook editor's **Import/Upload Notebook** option to upload `faultlens_kaggle_training.ipynb`.
3. Open Notebook Settings. Keep **Accelerator = None** (CPU). Do not select GPU or TPU.
4. Enable **Internet** if the setting is available, so the notebook can fetch the official UCI dataset.
5. Run **Run All** from the first cell to the last cell.
6. Check that the notebook prints:
   - dataset dimensions and target class distribution;
   - training, validation and test split counts;
   - validation comparison for Dummy, Logistic Regression, Random Forest and Extra Trees;
   - selected model and validation-selected threshold;
   - held-out test Precision, Recall, F1, F2, Average Precision and ROC-AUC;
   - the confusion matrix and artifact ZIP path.
7. Download `faultlens_training_artifacts.zip` from the notebook's Output/Files panel. It is written to `/kaggle/working/faultlens_training_artifacts.zip`.
8. Keep the original notebook and downloaded ZIP. Do not rely on the live notebook session as the only copy of your results.

## If Kaggle cannot download the dataset

1. Download the CSV from the official UCI dataset page: https://archive.ics.uci.edu/dataset/601/ai4i.
2. Add the downloaded `ai4i2020.csv` to the Kaggle notebook using **Add Input / Upload**.
3. Rerun all cells. The notebook searches Kaggle input directories for a file named `ai4i2020.csv`.

## Colab fallback

1. Open https://colab.research.google.com.
2. Choose **File → Upload notebook** and upload `faultlens_kaggle_training.ipynb`.
3. Choose **Runtime → Change runtime type → CPU** (no accelerator).
4. Run all cells. If UCI download fails, upload the official CSV into the Colab session; the notebook searches `/content`.
5. Download `/content/faultlens_training_artifacts.zip` from the Files panel.

## What is inside the ZIP

- `faultlens_model.joblib` — fitted preprocessing + classifier pipeline.
- `metadata.json` — feature list, model version, threshold, dataset source and test metrics.
- `evaluation.json` and `classification_report.txt` — held-out test evaluation.
- `model_comparison_validation.csv` — candidate comparison using validation results.
- `permutation_importance.csv` and `.png` — model-agnostic feature importance.
- `target_distribution.png`, `confusion_matrix.png`, `precision_recall_curve.png`, `roc_curve.png` — experiment figures.
- `ARTIFACT_README.txt` — brief artifact notes.

## After downloading

1. Extract the ZIP in the local FaultLens repository under `ml/artifacts/` or another clearly named folder.
2. Tell Claude Code where the ZIP was extracted.
3. Ask Claude Code to inspect `metadata.json`, verify that the model reloads, run a prediction smoke test, and integrate the pipeline into the FastAPI service.
4. Do not publish the model as a real-world validated industrial safety system. AI4I 2020 is a synthetic benchmark, and the model is only evaluated on a held-out split of that dataset.

## Research integrity checklist

- Keep `TWF`, `HDF`, `PWF`, `OSF`, and `RNF` out of the input features when predicting `Machine failure`.
- Keep `UDI`/`UID` and `Product ID` out of the model features.
- Do not use the test set to choose the model or threshold.
- Do not use accuracy as the headline metric because failure events are rare.
- Report Precision, Recall, F1, F2, Average Precision, ROC-AUC and the confusion matrix.
- State clearly that the data are synthetic and the task is row-level classification, not remaining-useful-life estimation or proven early warning.
