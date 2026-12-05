# FaultLens training pipeline: AI4I 2020 · v2 engineered features + 5-fold CV
# Exported from notebooks/faultlens_ai4i_v2.ipynb (the notebook that was run on Kaggle). Same code, cell by cell;
# markdown cells are kept as comments and notebook-only lines (%pip, !) are commented out.
#
# Run from this folder:  python ai4i_v2_features_cv.py
# Install first:         pip install -r requirements.txt
# Outputs go to ./faultlens_training_output/ (on Kaggle they went to /kaggle/working).

try:  # notebooks have display(); in a plain script it just prints
    display  # noqa: B018
except NameError:
    display = print



# # FaultLens v2 — AI4I Predictive Maintenance Model Training
#
# **What changed from v1**
# 1. **Physics-based engineered features** computed *inside* the saved pipeline (temperature difference, mechanical power, tool-wear × torque strain). The model still takes the same six raw inputs, so the API contract is unchanged.
# 2. **HistGradientBoosting** added as a candidate (required by the project spec, missing in v1).
# 3. **Model and threshold selection by stratified 5-fold cross-validation** on train+validation (85%) instead of a single 1,500-row validation split with 51 positives.
# 4. **The held-out test set is identical to v1** (same seed and split procedure), so v1 and v2 test results are directly comparable. The test set is used once, for the selected model only.
# 5. **Per-failure-mode error analysis** on the test set (failure-mode labels used for analysis only, never as inputs).
#
# **Environment:** Kaggle Notebook, CPU (Accelerator = None), Internet on. Also works in Colab.
#
# **Dataset:** UCI AI4I 2020 — 10,000 rows, synthetic benchmark. Row-level machine-failure classification, not remaining-useful-life prediction.


# ## 1. Environment setup
#
# In Kaggle, set **Accelerator = None** (CPU). Enable Internet if the notebook settings allow it, because the first data-loading option downloads the official UCI dataset. If Internet is unavailable, add the official CSV as a notebook input and the fallback loader will find it.


# %% cell 3
# %pip -q install ucimlrepo joblib  # notebook-only


# %% cell 4
import json
import os
import shutil
import sys
import zipfile
import warnings
from datetime import datetime, timezone
from pathlib import Path

import joblib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import sklearn
import seaborn as sns

from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    balanced_accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    fbeta_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    ConfusionMatrixDisplay,
    PrecisionRecallDisplay,
    RocCurveDisplay,
)
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler

warnings.filterwarnings("ignore", category=FutureWarning)
RANDOM_STATE = 42
np.random.seed(RANDOM_STATE)

# Kaggle uses /kaggle/working; Colab normally uses /content.
if Path('/kaggle/working').exists():
    WORK_ROOT = Path('/kaggle/working')
else:
    WORK_ROOT = Path('/content') if Path('/content').exists() else Path.cwd()

OUTPUT_DIR = WORK_ROOT / 'faultlens_training_output'
if OUTPUT_DIR.exists():
    shutil.rmtree(OUTPUT_DIR)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

print('Working directory:', WORK_ROOT)
print('Output directory:', OUTPUT_DIR)
print('scikit-learn:', sklearn.__version__)


# ## 2. Load the official UCI dataset
#
# Primary route: `ucimlrepo` dataset ID 601, which fetches from the UCI Machine Learning Repository. Fallback route: an uploaded `ai4i2020.csv` file under `/kaggle/input`, `/content`, or the current working directory. The fallback does not search for or silently substitute a third-party dataset.


# %% cell 6
DATA_SOURCE = None

def find_uploaded_ai4i_csv():
    search_roots = [Path('/kaggle/input'), Path('/content'), Path.cwd()]
    seen = set()
    for root in search_roots:
        if not root.exists():
            continue
        for path in root.rglob('ai4i2020.csv'):
            resolved = str(path.resolve())
            if resolved not in seen and path.is_file():
                seen.add(resolved)
                return path
    return None

try:
    from ucimlrepo import fetch_ucirepo
    uci_dataset = fetch_ucirepo(id=601)
    X_uci = uci_dataset.data.features.copy()
    y_uci = uci_dataset.data.targets.copy()
    df = pd.concat([X_uci, y_uci], axis=1)
    DATA_SOURCE = 'UCI Machine Learning Repository, dataset ID 601, retrieved with ucimlrepo'
    print('Loaded official UCI dataset with ucimlrepo.')
except Exception as exc:
    print('UCI API download did not work:', repr(exc))
    csv_path = find_uploaded_ai4i_csv()
    if csv_path is None:
        raise RuntimeError(
            'Could not download UCI dataset and could not find ai4i2020.csv. '
            'Download the official CSV from https://archive.ics.uci.edu/dataset/601/ai4i '
            'and add it as a Kaggle Notebook input, then rerun this cell.'
        )
    df = pd.read_csv(csv_path, encoding='utf-8-sig')
    DATA_SOURCE = f'Official UCI ai4i2020.csv uploaded as notebook input: {csv_path}'
    print('Loaded uploaded CSV:', csv_path)

# Normalize whitespace in column headers but preserve the official names otherwise.
df.columns = [str(c).strip().lstrip('\ufeff') for c in df.columns]

# ucimlrepo returns column names without units (e.g. 'Air temperature'); the raw CSV uses
# 'Air temperature [K]'. Normalise to the CSV names so both load paths behave identically.
UNIT_RENAMES = {
    'Air temperature': 'Air temperature [K]',
    'Process temperature': 'Process temperature [K]',
    'Rotational speed': 'Rotational speed [rpm]',
    'Torque': 'Torque [Nm]',
    'Tool wear': 'Tool wear [min]',
}
df = df.rename(columns={k: v for k, v in UNIT_RENAMES.items() if k in df.columns})
print('Data source:', DATA_SOURCE)
print('Dataset shape:', df.shape)
display(df.head())


# ## 3. Dataset audit and feature definition
#
# The primary target is `Machine failure`. Only these six predictors are permitted: `Type`, `Air temperature [K]`, `Process temperature [K]`, `Rotational speed [rpm]`, `Torque [Nm]`, and `Tool wear [min]`.
#
# Identifiers (`UDI`/`UID`, `Product ID`) and all five failure-mode target columns (`TWF`, `HDF`, `PWF`, `OSF`, `RNF`) are excluded from the model inputs. The failure-mode labels must never be used to predict `Machine failure` because that would leak target information.


# %% cell 8
TARGET = 'Machine failure'
FEATURES = [
    'Type',
    'Air temperature [K]',
    'Process temperature [K]',
    'Rotational speed [rpm]',
    'Torque [Nm]',
    'Tool wear [min]',
]
LEAKAGE_COLUMNS = {'TWF', 'HDF', 'PWF', 'OSF', 'RNF', TARGET}

# Accommodate common capitalization variants of the identifier only; the model features/target must match.
if 'UID' in df.columns and 'UDI' not in df.columns:
    df = df.rename(columns={'UID': 'UDI'})

missing = [c for c in FEATURES + [TARGET] if c not in df.columns]
if missing:
    raise ValueError(f'Missing required columns: {missing}. Actual columns: {list(df.columns)}')

assert not (set(FEATURES) & LEAKAGE_COLUMNS), 'Target leakage detected in feature list.'
assert not any(c in FEATURES for c in ['UDI', 'UID', 'Product ID']), 'Identifier leakage detected.'

print('Shape:', df.shape)
print('Duplicate rows:', int(df.duplicated().sum()))
print('Missing values:')
display(df[FEATURES + [TARGET]].isna().sum().rename('missing_count').to_frame())
print('Target distribution:')
target_counts = df[TARGET].value_counts(dropna=False).sort_index()
display(target_counts.rename('rows').to_frame())
print('Positive class rate:', round(float(df[TARGET].mean()) * 100, 3), '%')
print('Numeric feature summary:')
display(df[FEATURES[1:] + [TARGET]].describe().T)

for optional_label in ['TWF', 'HDF', 'PWF', 'OSF', 'RNF']:
    if optional_label in df.columns:
        print(f'{optional_label} counts:', df[optional_label].value_counts(dropna=False).to_dict())

if df[TARGET].isna().any():
    raise ValueError('Target contains missing values; inspect the source before training.')
if set(df[TARGET].unique()) - {0, 1}:
    raise ValueError(f'Expected binary target 0/1, got {sorted(df[TARGET].unique())}')


# %% cell 9
plt.figure(figsize=(6, 4))
ax = sns.countplot(data=df, x=TARGET)
ax.set_title('Machine failure class distribution')
ax.set_xlabel('Machine failure (0 = no, 1 = yes)')
ax.set_ylabel('Number of rows')
plt.tight_layout()
plt.savefig(OUTPUT_DIR / 'target_distribution.png', dpi=160)
plt.show()


# ## 4. Split: identical held-out test set to v1
#
# The same two-stage stratified split as v1 (seed 42) reproduces the exact same 15% test set. The v1 train and validation parts are then combined into one 85% development set for cross-validation.


# %% cell 11
X = df[FEATURES].copy()
y = df[TARGET].astype(int).copy()

X_train, X_temp, y_train, y_temp = train_test_split(
    X, y, test_size=0.30, random_state=RANDOM_STATE, stratify=y
)
X_val, X_test, y_val, y_test = train_test_split(
    X_temp, y_temp, test_size=0.50, random_state=RANDOM_STATE, stratify=y_temp
)
X_dev = pd.concat([X_train, X_val])
y_dev = pd.concat([y_train, y_val])

for split_name, split_y in [('development (CV)', y_dev), ('test (held out)', y_test)]:
    print(f'{split_name:17s}: n={len(split_y):5d}, positives={int(split_y.sum()):4d}, '
          f'positive_rate={split_y.mean():.4%}')

assert len(X_dev) + len(X_test) == len(X)
assert not set(X_dev.index) & set(X_test.index), 'Development and test rows overlap.'
assert set(X_dev.columns) == set(FEATURES)


# ## 5. Physics-based feature engineering
#
# AI4I's failure modes are defined by physical conditions, so the following derived features are added inside the pipeline:
#
# | Feature | Formula | Related failure mode |
# |---|---|---|
# | `temp_diff_k` | process temperature − air temperature | heat dissipation (HDF) |
# | `power_w` | torque × rotational speed × 2π / 60 | power failure (PWF) |
# | `strain_min_nm` | tool wear × torque | overstrain (OSF) |
#
# They are computed only from the six permitted inputs, so no target information is used. The function lives in a small module, `faultlens_features.py`, written next to the notebook and packaged in the artifact ZIP. The saved joblib pipeline references it by import path, so the backend must have this file importable to load the model.


# %% cell 13
FEATURE_MODULE_SOURCE = '''"""FaultLens feature engineering. Required to load faultlens_model.joblib (v2+)."""
import numpy as np
import pandas as pd

ENGINEERED_FEATURES = ['temp_diff_k', 'power_w', 'strain_min_nm']


def add_engineered_features(X):
    X = pd.DataFrame(X).copy()
    X['temp_diff_k'] = X['Process temperature [K]'] - X['Air temperature [K]']
    X['power_w'] = X['Torque [Nm]'] * X['Rotational speed [rpm]'] * 2 * np.pi / 60
    X['strain_min_nm'] = X['Tool wear [min]'] * X['Torque [Nm]']
    return X
'''

feature_module_path = WORK_ROOT / 'faultlens_features.py'
feature_module_path.write_text(FEATURE_MODULE_SOURCE)
shutil.copy(feature_module_path, OUTPUT_DIR / 'faultlens_features.py')
if str(WORK_ROOT) not in sys.path:
    sys.path.insert(0, str(WORK_ROOT))
import importlib
import faultlens_features
importlib.reload(faultlens_features)
from faultlens_features import ENGINEERED_FEATURES, add_engineered_features

preview = add_engineered_features(X_dev.head())
display(preview)
assert not (set(preview.columns) & LEAKAGE_COLUMNS), 'Target leakage detected after feature engineering.'


# ## 6. Candidate models
#
# Each candidate is a full pipeline fitted from the six raw inputs. `Random Forest — raw features (v1 config)` reproduces the v1 selected model so the effect of the engineered features is visible in the same cross-validation.


# %% cell 15
try:
    one_hot = OneHotEncoder(handle_unknown='ignore', sparse_output=False)
except TypeError:  # Compatibility with older scikit-learn versions.
    one_hot = OneHotEncoder(handle_unknown='ignore', sparse=False)


def make_preprocessor(numeric_features):
    return ColumnTransformer(
        transformers=[
            ('categorical', Pipeline([
                ('imputer', SimpleImputer(strategy='most_frequent')),
                ('onehot', clone(one_hot)),
            ]), ['Type']),
            ('numeric', Pipeline([
                ('imputer', SimpleImputer(strategy='median')),
                ('scaler', StandardScaler()),
            ]), numeric_features),
        ],
        remainder='drop',
    )


def make_pipeline(estimator, engineered=True):
    numeric = FEATURES[1:] + (ENGINEERED_FEATURES if engineered else [])
    steps = []
    if engineered:
        steps.append(('engineer', FunctionTransformer(add_engineered_features)))
    steps += [('preprocessor', make_preprocessor(numeric)), ('classifier', clone(estimator))]
    return Pipeline(steps)


rf = RandomForestClassifier(
    n_estimators=300, max_features='sqrt', min_samples_leaf=2,
    class_weight='balanced_subsample', n_jobs=-1, random_state=RANDOM_STATE
)
candidates = {
    'Dummy baseline': make_pipeline(DummyClassifier(strategy='most_frequent'), engineered=False),
    'Random Forest — raw features (v1 config)': make_pipeline(rf, engineered=False),
    'Logistic Regression (balanced)': make_pipeline(LogisticRegression(
        max_iter=5000, class_weight='balanced', solver='liblinear', random_state=RANDOM_STATE)),
    'Random Forest (balanced)': make_pipeline(rf),
    'Extra Trees (balanced)': make_pipeline(ExtraTreesClassifier(
        n_estimators=300, max_features='sqrt', min_samples_leaf=2,
        class_weight='balanced', n_jobs=-1, random_state=RANDOM_STATE)),
    'HistGradientBoosting (balanced)': make_pipeline(HistGradientBoostingClassifier(
        learning_rate=0.05, max_iter=300, max_leaf_nodes=31, l2_regularization=1.0,
        class_weight='balanced', early_stopping=False, random_state=RANDOM_STATE)),
}
print('Candidates:', list(candidates))


# ## 7. Stratified 5-fold cross-validation and threshold selection
#
# For each candidate, out-of-fold scores are produced on the 85% development set. The model is selected by out-of-fold Average Precision (PR-AUC). The decision threshold is chosen on the same out-of-fold scores by maximising F2, which weights recall above precision. The test set is not touched.


# %% cell 17
def choose_threshold_for_f2(y_true, scores):
    candidates_t = np.unique(np.concatenate([np.linspace(0.01, 0.99, 199), scores]))
    best = {'threshold': 0.5, 'f2': -1.0, 'precision': 0.0, 'recall': 0.0}
    for threshold in candidates_t:
        pred = (scores >= threshold).astype(int)
        p = precision_score(y_true, pred, zero_division=0)
        r = recall_score(y_true, pred, zero_division=0)
        f2 = fbeta_score(y_true, pred, beta=2, zero_division=0)
        # Prefer higher precision when F2 is tied to avoid needless false alarms.
        if (f2 > best['f2']) or (np.isclose(f2, best['f2']) and p > best['precision']):
            best = {'threshold': float(threshold), 'f2': float(f2),
                    'precision': float(p), 'recall': float(r)}
    return best


def metrics_at_threshold(y_true, scores, threshold):
    pred = (scores >= threshold).astype(int)
    return {
        'precision': float(precision_score(y_true, pred, zero_division=0)),
        'recall': float(recall_score(y_true, pred, zero_division=0)),
        'f1': float(f1_score(y_true, pred, zero_division=0)),
        'f2': float(fbeta_score(y_true, pred, beta=2, zero_division=0)),
        'average_precision': float(average_precision_score(y_true, scores)),
        'roc_auc': float(roc_auc_score(y_true, scores)),
        'balanced_accuracy': float(balanced_accuracy_score(y_true, pred)),
    }


cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
cv_rows, cv_thresholds = [], {}
for name, pipe in candidates.items():
    print(f'Cross-validating: {name}')
    oof = cross_val_predict(pipe, X_dev, y_dev, cv=cv, method='predict_proba', n_jobs=1)[:, 1]
    threshold = 0.5 if name == 'Dummy baseline' else choose_threshold_for_f2(y_dev, oof)['threshold']
    cv_thresholds[name] = threshold
    fold_ap = [average_precision_score(y_dev.iloc[te], oof[te]) for _, te in cv.split(X_dev, y_dev)]
    row = {'model': name, 'threshold': threshold}
    row.update(metrics_at_threshold(y_dev, oof, threshold))
    row['fold_ap_mean'] = float(np.mean(fold_ap))
    row['fold_ap_std'] = float(np.std(fold_ap))
    cv_rows.append(row)

cv_results = pd.DataFrame(cv_rows).sort_values(['average_precision', 'f2'], ascending=False).reset_index(drop=True)
display(cv_results.style.format({c: '{:.4f}' for c in cv_results.columns if c != 'model'}))
cv_results.to_csv(OUTPUT_DIR / 'model_comparison_cv.csv', index=False)

eligible = cv_results[~cv_results['model'].isin(['Dummy baseline'])]
BEST_MODEL_NAME = str(eligible.iloc[0]['model'])
BEST_THRESHOLD = float(cv_thresholds[BEST_MODEL_NAME])
print('Selected by out-of-fold Average Precision:', BEST_MODEL_NAME)
print('Selected out-of-fold F2 threshold:', BEST_THRESHOLD)


# ## 8. Refit the selected model and evaluate once on the held-out test set
#
# The selected pipeline is refitted on the full 85% development set. The frozen threshold from cross-validation is applied to the untouched test set.


# %% cell 19
BEST_MODEL = clone(candidates[BEST_MODEL_NAME])
BEST_MODEL.fit(X_dev, y_dev)

test_scores = BEST_MODEL.predict_proba(X_test)[:, list(BEST_MODEL.classes_).index(1)]
test_metrics = metrics_at_threshold(y_test, test_scores, BEST_THRESHOLD)
test_predictions = (test_scores >= BEST_THRESHOLD).astype(int)
cm = confusion_matrix(y_test, test_predictions, labels=[0, 1])
report_text = classification_report(y_test, test_predictions, digits=4, zero_division=0)

print('FINAL HELD-OUT TEST RESULTS (v2)')
print('Selected model:', BEST_MODEL_NAME)
print('Frozen threshold:', BEST_THRESHOLD)
for metric_name, value in test_metrics.items():
    print(f'{metric_name:20s}: {value:.4f}')
print('Confusion matrix [[TN, FP], [FN, TP]]:')
print(cm)
print('\nClassification report:')
print(report_text)
(OUTPUT_DIR / 'classification_report.txt').write_text(report_text)

fig, ax = plt.subplots(figsize=(5, 4))
ConfusionMatrixDisplay(confusion_matrix=cm, display_labels=['No failure', 'Failure']).plot(
    ax=ax, cmap='Blues', colorbar=False)
ax.set_title('Held-out test confusion matrix (v2)')
plt.tight_layout(); plt.savefig(OUTPUT_DIR / 'confusion_matrix.png', dpi=160); plt.show()

fig, ax = plt.subplots(figsize=(6, 5))
PrecisionRecallDisplay.from_predictions(y_test, test_scores, ax=ax, name=BEST_MODEL_NAME)
ax.set_title('Held-out test precision-recall curve (v2)')
plt.tight_layout(); plt.savefig(OUTPUT_DIR / 'precision_recall_curve.png', dpi=160); plt.show()

fig, ax = plt.subplots(figsize=(6, 5))
RocCurveDisplay.from_predictions(y_test, test_scores, ax=ax, name=BEST_MODEL_NAME)
ax.set_title('Held-out test ROC curve (v2)')
plt.tight_layout(); plt.savefig(OUTPUT_DIR / 'roc_curve.png', dpi=160); plt.show()


# ## 9. Error analysis by failure mode
#
# Failure-mode labels are used here **only to analyse** which kinds of failures the model catches. They are never model inputs. A row can carry more than one mode; a few failures carry none.


# %% cell 21
mode_cols = [c for c in ['TWF', 'HDF', 'PWF', 'OSF', 'RNF'] if c in df.columns]
test_frame = df.loc[X_test.index, mode_cols + [TARGET]].copy()
test_frame['predicted'] = test_predictions
rows = []
for mode in mode_cols:
    subset = test_frame[test_frame[mode] == 1]
    rows.append({'failure_mode': mode, 'test_rows_with_mode': int(len(subset)),
                 'caught': int(subset['predicted'].sum()),
                 'recall': float(subset['predicted'].mean()) if len(subset) else float('nan')})
no_mode = test_frame[(test_frame[TARGET] == 1) & (test_frame[mode_cols].sum(axis=1) == 0)]
rows.append({'failure_mode': 'failure with no mode label', 'test_rows_with_mode': int(len(no_mode)),
             'caught': int(no_mode['predicted'].sum()),
             'recall': float(no_mode['predicted'].mean()) if len(no_mode) else float('nan')})
failure_mode_analysis = pd.DataFrame(rows)
display(failure_mode_analysis)
failure_mode_analysis.to_csv(OUTPUT_DIR / 'failure_mode_recall_test.csv', index=False)


# ## 8. Model-agnostic feature importance
#
# Permutation importance is computed on the held-out test split using Average Precision as the scoring metric. It indicates which features most affect this model's test-set score; it does not establish causation.


# %% cell 23
perm = permutation_importance(
    BEST_MODEL, X_test, y_test,
    scoring='average_precision', n_repeats=5,
    random_state=RANDOM_STATE, n_jobs=-1,
)
importance = pd.DataFrame({
    'feature': FEATURES,
    'importance_mean': perm.importances_mean,
    'importance_std': perm.importances_std,
}).sort_values('importance_mean', ascending=False)
display(importance)
importance.to_csv(OUTPUT_DIR / 'permutation_importance.csv', index=False)

plt.figure(figsize=(7, 4))
sns.barplot(data=importance, x='importance_mean', y='feature')
plt.title('Permutation importance (test Average Precision)')
plt.xlabel('Decrease in Average Precision after permutation')
plt.ylabel('Feature')
plt.tight_layout()
plt.savefig(OUTPUT_DIR / 'permutation_importance.png', dpi=160)
plt.show()


# ## 11. Save trained model, evaluation metadata and artifact package
#
# The saved pipeline contains feature engineering, preprocessing and the classifier. Loading it requires `faultlens_features.py` to be importable (it is included in the ZIP). The score is a `predict_proba`-derived classifier score, not a calibrated probability.


# %% cell 25
MODEL_VERSION = 'faultlens-0.2.0'
model_path = OUTPUT_DIR / 'faultlens_model.joblib'
joblib.dump(BEST_MODEL, model_path)

metadata = {
    'project': 'FaultLens',
    'model_version': MODEL_VERSION,
    'model_name': BEST_MODEL_NAME,
    'dataset': 'AI4I 2020 Predictive Maintenance Dataset',
    'dataset_source': 'https://archive.ics.uci.edu/dataset/601/ai4i',
    'dataset_doi': '10.24432/C5HS5C',
    'dataset_license': 'CC BY 4.0',
    'dataset_note': 'Synthetic benchmark dataset; not real factory telemetry.',
    'data_loaded_from': DATA_SOURCE,
    'task': 'row-level binary machine-failure classification',
    'target': TARGET,
    'features': FEATURES,
    'engineered_features': ENGINEERED_FEATURES,
    'feature_module': 'faultlens_features.py (must be importable to load the joblib pipeline)',
    'random_state': RANDOM_STATE,
    'split': {'development_cv': 0.85, 'test': 0.15, 'stratified': True,
              'test_identical_to_v1': True, 'cv_folds': 5},
    'model_selection_metric': 'out-of-fold average_precision (5-fold stratified CV on development set)',
    'threshold_selection_metric': 'out-of-fold F2',
    'decision_threshold': BEST_THRESHOLD,
    'test_metrics': test_metrics,
    'test_confusion_matrix_tn_fp_fn_tp': cm.ravel().tolist(),
    'development_rows': int(len(X_dev)),
    'test_rows': int(len(X_test)),
    'positive_rate_full_dataset': float(y.mean()),
    'trained_at_utc': datetime.now(timezone.utc).isoformat(),
    'scikit_learn_version': sklearn.__version__,
    'score_note': 'predict_proba-derived classifier score; not independently calibrated.',
}
with open(OUTPUT_DIR / 'metadata.json', 'w') as f:
    json.dump(metadata, f, indent=2)

with open(OUTPUT_DIR / 'evaluation.json', 'w') as f:
    json.dump({
        'selected_model': BEST_MODEL_NAME,
        'threshold': BEST_THRESHOLD,
        'metrics': test_metrics,
        'confusion_matrix': cm.tolist(),
        'classification_report': classification_report(
            y_test, test_predictions, output_dict=True, zero_division=0),
        'failure_mode_recall_test': failure_mode_analysis.to_dict(orient='records'),
    }, f, indent=2)

(OUTPUT_DIR / 'ARTIFACT_README.txt').write_text(
    'FaultLens training artifacts (v2)\n'
    '================================\n'
    f'Model: {BEST_MODEL_NAME}\n'
    f'Model version: {MODEL_VERSION}\n'
    f'Decision threshold: {BEST_THRESHOLD:.6f}\n'
    'The dataset is synthetic. This artifact performs row-level classification only.\n'
    'Put faultlens_features.py on the Python path, then load faultlens_model.joblib with joblib\n'
    'and pass a DataFrame with the six raw feature columns listed in metadata.json.\n'
)

zip_path = WORK_ROOT / 'faultlens_training_artifacts.zip'
if zip_path.exists():
    zip_path.unlink()
with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
    for path in OUTPUT_DIR.rglob('*'):
        if path.is_file():
            zf.write(path, arcname=path.relative_to(OUTPUT_DIR))

print('Saved model:', model_path)
print('Artifact ZIP:', zip_path)
print('ZIP size (MB):', round(zip_path.stat().st_size / (1024 * 1024), 3))


# ## 12. Verify that the saved model reloads and predicts
#
# Reload the pipeline in a fresh namespace and check it gives the same scores on raw six-column inputs.


# %% cell 27
reloaded = joblib.load(model_path)
smoke_rows = X_test.head(5).copy()
smoke_scores = reloaded.predict_proba(smoke_rows)[:, list(reloaded.classes_).index(1)]
assert len(smoke_scores) == len(smoke_rows)
assert np.isfinite(smoke_scores).all()
assert ((smoke_scores >= 0) & (smoke_scores <= 1)).all()
assert np.allclose(smoke_scores, test_scores[:5])
print('Reload smoke test passed.')
display(pd.DataFrame({
    'actual_machine_failure': y_test.head(5).to_numpy(),
    'model_score': smoke_scores,
    'predicted_failure_at_threshold': (smoke_scores >= BEST_THRESHOLD).astype(int),
}))


# %% cell 28
from IPython.display import FileLink, display
print('Download the ZIP from the notebook output files, or use this link:')
display(FileLink(str(zip_path)))
print('Artifact location:', zip_path)
