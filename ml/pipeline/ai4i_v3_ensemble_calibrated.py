# FaultLens training pipeline: AI4I 2020 · v3 tuned RF/HGB soft-vote ensemble, Platt calibration, bootstrap CIs (the model the app uses)
# Exported from notebooks/faultlens_ai4i_v3.ipynb (the notebook that was run on Kaggle). Same code, cell by cell;
# markdown cells are kept as comments and notebook-only lines (%pip, !) are commented out.
#
# Run from this folder:  python ai4i_v3_ensemble_calibrated.py
# Install first:         pip install -r requirements.txt
# Outputs go to ./faultlens_training_output/ (on Kaggle they went to /kaggle/working).

try:  # notebooks have display(); in a plain script it just prints
    display  # noqa: B018
except NameError:
    display = print



# # FaultLens v3 — AI4I Predictive Maintenance Model Training
#
# **What changed from v2**
# 1. **Small hyperparameter search** for Random Forest and HistGradientBoosting inside the same 5-fold cross-validation (no test-set tuning).
# 2. **Soft-voting ensemble** of the best Random Forest and best HistGradientBoosting configurations as an extra candidate.
# 3. **Probability calibration (Platt scaling)** fitted on out-of-fold development scores, so the exported risk score behaves like a probability. Platt scaling is monotonic, so it does not change rankings or threshold decisions.
# 4. **95% bootstrap confidence intervals** on every held-out test metric, because the test set holds only 51 failures.
#
# Unchanged from v2: the same six raw inputs, physics-based engineered features inside the pipeline, F2 threshold selection on out-of-fold scores, and the **same held-out test set as v1 and v2**, used once.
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
from sklearn.calibration import CalibrationDisplay
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import (
    ExtraTreesClassifier, HistGradientBoostingClassifier, RandomForestClassifier, VotingClassifier,
)
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    log_loss,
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
#
# From v3, the same module also defines `PlattCalibratedModel`, the small wrapper that applies the calibration step to the saved pipeline.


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


class PlattCalibratedModel:
    # Maps the wrapped model's positive-class score through a fitted sigmoid.

    def __init__(self, model, a, b, threshold):
        self.model = model
        self.a = float(a)
        self.b = float(b)
        self.threshold = float(threshold)
        self.classes_ = np.array([0, 1])

    def raw_score(self, X):
        return self.model.predict_proba(X)[:, list(self.model.classes_).index(1)]

    def calibrate(self, scores):
        return 1.0 / (1.0 + np.exp(-(self.a * np.asarray(scores) + self.b)))

    def predict_proba(self, X):
        p = self.calibrate(self.raw_score(X))
        return np.column_stack([1.0 - p, p])

    def predict(self, X):
        return (self.predict_proba(X)[:, 1] >= self.threshold).astype(int)
'''

feature_module_path = WORK_ROOT / 'faultlens_features.py'
feature_module_path.write_text(FEATURE_MODULE_SOURCE)
shutil.copy(feature_module_path, OUTPUT_DIR / 'faultlens_features.py')
if str(WORK_ROOT) not in sys.path:
    sys.path.insert(0, str(WORK_ROOT))
import importlib
import faultlens_features
importlib.reload(faultlens_features)
from faultlens_features import ENGINEERED_FEATURES, PlattCalibratedModel, add_engineered_features

preview = add_engineered_features(X_dev.head())
display(preview)
assert not (set(preview.columns) & LEAKAGE_COLUMNS), 'Target leakage detected after feature engineering.'


# ## 6. Candidate models and hyperparameter search
#
# Each candidate is a full pipeline fitted from the six raw inputs. A small grid for Random Forest and HistGradientBoosting is evaluated inside the same cross-validation as every other candidate. `Random Forest — raw features (v1 config)` is kept to show the effect of the engineered features.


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


def make_rf(min_samples_leaf=2, max_features='sqrt'):
    return RandomForestClassifier(
        n_estimators=300, max_features=max_features, min_samples_leaf=min_samples_leaf,
        class_weight='balanced_subsample', n_jobs=-1, random_state=RANDOM_STATE)


def make_hgb(learning_rate=0.05, max_leaf_nodes=31, max_iter=300):
    return HistGradientBoostingClassifier(
        learning_rate=learning_rate, max_iter=max_iter, max_leaf_nodes=max_leaf_nodes,
        l2_regularization=1.0, class_weight='balanced', early_stopping=False,
        random_state=RANDOM_STATE)


RF_GRID = {
    'RF leaf=1 feat=sqrt': dict(min_samples_leaf=1, max_features='sqrt'),
    'RF leaf=2 feat=sqrt (v2)': dict(min_samples_leaf=2, max_features='sqrt'),
    'RF leaf=4 feat=sqrt': dict(min_samples_leaf=4, max_features='sqrt'),
    'RF leaf=2 feat=0.5': dict(min_samples_leaf=2, max_features=0.5),
}
HGB_GRID = {
    'HGB lr=0.05 leaves=31 (v2)': dict(learning_rate=0.05, max_leaf_nodes=31),
    'HGB lr=0.05 leaves=15': dict(learning_rate=0.05, max_leaf_nodes=15),
    'HGB lr=0.1 leaves=15': dict(learning_rate=0.1, max_leaf_nodes=15),
    'HGB lr=0.03 leaves=31 iter=500': dict(learning_rate=0.03, max_leaf_nodes=31, max_iter=500),
}

candidates = {
    'Dummy baseline': make_pipeline(DummyClassifier(strategy='most_frequent'), engineered=False),
    'Random Forest — raw features (v1 config)': make_pipeline(make_rf(), engineered=False),
    'Logistic Regression (balanced)': make_pipeline(LogisticRegression(
        max_iter=5000, class_weight='balanced', solver='liblinear', random_state=RANDOM_STATE)),
    'Extra Trees (balanced)': make_pipeline(ExtraTreesClassifier(
        n_estimators=300, max_features='sqrt', min_samples_leaf=2,
        class_weight='balanced', n_jobs=-1, random_state=RANDOM_STATE)),
}
candidates.update({name: make_pipeline(make_rf(**params)) for name, params in RF_GRID.items()})
candidates.update({name: make_pipeline(make_hgb(**params)) for name, params in HGB_GRID.items()})
print(len(candidates), 'candidates:', list(candidates))


# ## 7. Stratified 5-fold cross-validation, ensemble and threshold selection
#
# Every candidate gets out-of-fold scores on the 85% development set (same folds for all). The soft-voting ensemble's out-of-fold score is the mean of the best RF and best HGB out-of-fold scores, which is exactly what soft voting computes. The model is selected by out-of-fold Average Precision; the threshold maximises out-of-fold F2. The test set is not touched.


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
cv_rows, cv_thresholds, oof_scores = [], {}, {}
for name, pipe in candidates.items():
    print(f'Cross-validating: {name}')
    oof = cross_val_predict(pipe, X_dev, y_dev, cv=cv, method='predict_proba', n_jobs=1)[:, 1]
    oof_scores[name] = oof
    threshold = 0.5 if name == 'Dummy baseline' else choose_threshold_for_f2(y_dev, oof)['threshold']
    cv_thresholds[name] = threshold
    fold_ap = [average_precision_score(y_dev.iloc[te], oof[te]) for _, te in cv.split(X_dev, y_dev)]
    row = {'model': name, 'threshold': threshold}
    row.update(metrics_at_threshold(y_dev, oof, threshold))
    row['fold_ap_mean'] = float(np.mean(fold_ap))
    row['fold_ap_std'] = float(np.std(fold_ap))
    cv_rows.append(row)

def ap_of(name):
    return average_precision_score(y_dev, oof_scores[name])

best_rf_name = max(RF_GRID, key=ap_of)
best_hgb_name = max(HGB_GRID, key=ap_of)
ENSEMBLE_NAME = f'Soft-vote ensemble ({best_rf_name} + {best_hgb_name})'
candidates[ENSEMBLE_NAME] = VotingClassifier(
    estimators=[('rf', clone(candidates[best_rf_name])), ('hgb', clone(candidates[best_hgb_name]))],
    voting='soft',
)
oof = (oof_scores[best_rf_name] + oof_scores[best_hgb_name]) / 2
oof_scores[ENSEMBLE_NAME] = oof
threshold = choose_threshold_for_f2(y_dev, oof)['threshold']
cv_thresholds[ENSEMBLE_NAME] = threshold
fold_ap = [average_precision_score(y_dev.iloc[te], oof[te]) for _, te in cv.split(X_dev, y_dev)]
row = {'model': ENSEMBLE_NAME, 'threshold': threshold}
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


# ## 8. Probability calibration (Platt scaling)
#
# Class-weighted models push scores upward, so a raw score of 0.4 does not mean a 40% failure rate. A one-feature logistic regression is fitted on the selected model's **out-of-fold** development scores (never on test rows) to map raw scores to calibrated probabilities. The mapping is strictly increasing, so the selected decision threshold is carried over exactly onto the calibrated scale.


# %% cell 19
oof_best = oof_scores[BEST_MODEL_NAME]
platt = LogisticRegression(C=1e6, solver='lbfgs', max_iter=1000)
platt.fit(oof_best.reshape(-1, 1), y_dev)
PLATT_A = float(platt.coef_[0][0])
PLATT_B = float(platt.intercept_[0])
assert PLATT_A > 0, 'Calibration mapping must be increasing.'


def platt_map(scores):
    return 1.0 / (1.0 + np.exp(-(PLATT_A * np.asarray(scores) + PLATT_B)))


RAW_THRESHOLD = BEST_THRESHOLD
CALIBRATED_THRESHOLD = float(platt_map(RAW_THRESHOLD))
print(f'Platt mapping: p = sigmoid({PLATT_A:.4f} * score + {PLATT_B:.4f})')
print(f'Raw threshold {RAW_THRESHOLD:.4f} -> calibrated threshold {CALIBRATED_THRESHOLD:.4f}')
print('Out-of-fold mean raw score vs failure rate:', round(float(oof_best.mean()), 4), 'vs', round(float(y_dev.mean()), 4))
print('Out-of-fold mean calibrated score         :', round(float(platt_map(oof_best).mean()), 4))


# ## 9. Refit the selected model and evaluate once on the held-out test set
#
# The selected pipeline is refitted on the full development set and wrapped with the calibration mapping. The frozen calibrated threshold is applied to the untouched test set. Calibration quality is reported with the Brier score and log loss (lower is better) for raw and calibrated scores.


# %% cell 21
BEST_MODEL = clone(candidates[BEST_MODEL_NAME])
BEST_MODEL.fit(X_dev, y_dev)
FINAL_MODEL = PlattCalibratedModel(BEST_MODEL, PLATT_A, PLATT_B, CALIBRATED_THRESHOLD)

test_scores_raw = FINAL_MODEL.raw_score(X_test)
test_scores = FINAL_MODEL.predict_proba(X_test)[:, 1]
test_metrics = metrics_at_threshold(y_test, test_scores, CALIBRATED_THRESHOLD)
test_predictions = (test_scores >= CALIBRATED_THRESHOLD).astype(int)
assert (test_predictions == (test_scores_raw >= RAW_THRESHOLD).astype(int)).all(), \
    'Calibration changed threshold decisions.'
cm = confusion_matrix(y_test, test_predictions, labels=[0, 1])
report_text = classification_report(y_test, test_predictions, digits=4, zero_division=0)

calibration_quality = {
    'brier_raw': float(brier_score_loss(y_test, test_scores_raw)),
    'brier_calibrated': float(brier_score_loss(y_test, test_scores)),
    'log_loss_raw': float(log_loss(y_test, np.clip(test_scores_raw, 1e-6, 1 - 1e-6))),
    'log_loss_calibrated': float(log_loss(y_test, np.clip(test_scores, 1e-6, 1 - 1e-6))),
}

print('FINAL HELD-OUT TEST RESULTS (v3)')
print('Selected model:', BEST_MODEL_NAME)
print(f'Frozen threshold: raw {RAW_THRESHOLD:.4f} / calibrated {CALIBRATED_THRESHOLD:.4f}')
for metric_name, value in test_metrics.items():
    print(f'{metric_name:20s}: {value:.4f}')
print('Confusion matrix [[TN, FP], [FN, TP]]:')
print(cm)
print('Calibration quality on test:', {k: round(v, 5) for k, v in calibration_quality.items()})
print('\nClassification report:')
print(report_text)
(OUTPUT_DIR / 'classification_report.txt').write_text(report_text)

fig, ax = plt.subplots(figsize=(5, 4))
ConfusionMatrixDisplay(confusion_matrix=cm, display_labels=['No failure', 'Failure']).plot(
    ax=ax, cmap='Blues', colorbar=False)
ax.set_title('Held-out test confusion matrix (v3)')
plt.tight_layout(); plt.savefig(OUTPUT_DIR / 'confusion_matrix.png', dpi=160); plt.show()

fig, ax = plt.subplots(figsize=(6, 5))
PrecisionRecallDisplay.from_predictions(y_test, test_scores, ax=ax, name=BEST_MODEL_NAME)
ax.set_title('Held-out test precision-recall curve (v3)')
plt.tight_layout(); plt.savefig(OUTPUT_DIR / 'precision_recall_curve.png', dpi=160); plt.show()

fig, ax = plt.subplots(figsize=(6, 5))
RocCurveDisplay.from_predictions(y_test, test_scores, ax=ax, name=BEST_MODEL_NAME)
ax.set_title('Held-out test ROC curve (v3)')
plt.tight_layout(); plt.savefig(OUTPUT_DIR / 'roc_curve.png', dpi=160); plt.show()

fig, ax = plt.subplots(figsize=(6, 5))
CalibrationDisplay.from_predictions(y_test, test_scores_raw, n_bins=8, strategy='quantile', ax=ax, name='Raw score')
CalibrationDisplay.from_predictions(y_test, test_scores, n_bins=8, strategy='quantile', ax=ax, name='Calibrated')
ax.set_title('Held-out test reliability diagram (v3)')
plt.tight_layout(); plt.savefig(OUTPUT_DIR / 'calibration_curve.png', dpi=160); plt.show()


# ## 10. 95% bootstrap confidence intervals
#
# The test set contains only 51 failures, so each metric has real uncertainty. The test rows are resampled with replacement 2,000 times (stratified by class, fixed seed); the model and threshold stay frozen.


# %% cell 23
rng = np.random.default_rng(RANDOM_STATE)
y_test_np = y_test.to_numpy()
pos_idx = np.flatnonzero(y_test_np == 1)
neg_idx = np.flatnonzero(y_test_np == 0)
N_BOOT = 2000
boot = {k: [] for k in ['precision', 'recall', 'f1', 'f2', 'average_precision', 'roc_auc', 'brier_calibrated']}
for _ in range(N_BOOT):
    idx = np.concatenate([rng.choice(pos_idx, len(pos_idx)), rng.choice(neg_idx, len(neg_idx))])
    m = metrics_at_threshold(y_test_np[idx], test_scores[idx], CALIBRATED_THRESHOLD)
    for k in boot:
        boot[k].append(brier_score_loss(y_test_np[idx], test_scores[idx]) if k == 'brier_calibrated' else m[k])

point = dict(test_metrics, brier_calibrated=calibration_quality['brier_calibrated'])
confidence_intervals = {
    k: {'point': float(point[k]),
        'ci95_low': float(np.percentile(v, 2.5)),
        'ci95_high': float(np.percentile(v, 97.5))}
    for k, v in boot.items()
}
ci_table = pd.DataFrame(confidence_intervals).T
display(ci_table.style.format('{:.4f}'))
ci_table.to_csv(OUTPUT_DIR / 'test_metrics_bootstrap_ci.csv')


# ## 11. Error analysis by failure mode
#
# Failure-mode labels are used here **only to analyse** which kinds of failures the model catches. They are never model inputs. A row can carry more than one mode; a few failures carry none.


# %% cell 25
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


# ## 12. Model-agnostic feature importance
#
# Permutation importance is computed on the held-out test split using Average Precision as the scoring metric. It indicates which features most affect this model's test-set score; it does not establish causation.


# %% cell 27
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


# ## 13. Save trained model, evaluation metadata and artifact package
#
# `faultlens_model.joblib` is a `PlattCalibratedModel` wrapping the fitted pipeline (feature engineering, preprocessing, classifier). `predict_proba` returns **calibrated** probabilities; `predict` applies the frozen calibrated threshold. Loading it requires `faultlens_features.py` to be importable (included in the ZIP).


# %% cell 29
MODEL_VERSION = 'faultlens-0.3.0'
model_path = OUTPUT_DIR / 'faultlens_model.joblib'
joblib.dump(FINAL_MODEL, model_path)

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
    'decision_threshold': CALIBRATED_THRESHOLD,
    'decision_threshold_note': 'Applies to calibrated predict_proba output.',
    'raw_score_threshold': RAW_THRESHOLD,
    'calibration': {'method': 'Platt scaling on out-of-fold development scores',
                    'a': PLATT_A, 'b': PLATT_B, 'test_quality': calibration_quality},
    'test_metrics_ci95': confidence_intervals,
    'hyperparameter_search': {'random_forest': list(RF_GRID), 'hist_gradient_boosting': list(HGB_GRID),
                              'best_rf': best_rf_name, 'best_hgb': best_hgb_name},
    'test_metrics': test_metrics,
    'test_confusion_matrix_tn_fp_fn_tp': cm.ravel().tolist(),
    'development_rows': int(len(X_dev)),
    'test_rows': int(len(X_test)),
    'positive_rate_full_dataset': float(y.mean()),
    'trained_at_utc': datetime.now(timezone.utc).isoformat(),
    'scikit_learn_version': sklearn.__version__,
    'score_note': 'Calibrated probability (Platt scaling fitted on out-of-fold development scores). '
                  'Calibrated on synthetic AI4I data only; not a real-world failure probability.',
}
with open(OUTPUT_DIR / 'metadata.json', 'w') as f:
    json.dump(metadata, f, indent=2)

with open(OUTPUT_DIR / 'evaluation.json', 'w') as f:
    json.dump({
        'selected_model': BEST_MODEL_NAME,
        'threshold': CALIBRATED_THRESHOLD,
        'raw_score_threshold': RAW_THRESHOLD,
        'metrics_ci95': confidence_intervals,
        'calibration_quality': calibration_quality,
        'metrics': test_metrics,
        'confusion_matrix': cm.tolist(),
        'classification_report': classification_report(
            y_test, test_predictions, output_dict=True, zero_division=0),
        'failure_mode_recall_test': failure_mode_analysis.to_dict(orient='records'),
    }, f, indent=2)

(OUTPUT_DIR / 'ARTIFACT_README.txt').write_text(
    'FaultLens training artifacts (v3)\n'
    '================================\n'
    f'Model: {BEST_MODEL_NAME}\n'
    f'Model version: {MODEL_VERSION}\n'
    f'Decision threshold (calibrated scale): {CALIBRATED_THRESHOLD:.6f}\n'
    'predict_proba returns calibrated probabilities (Platt scaling).\n'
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


# ## 14. Verify that the saved model reloads and predicts
#
# Reload the wrapper and check it reproduces the calibrated test scores on raw six-column inputs.


# %% cell 31
reloaded = joblib.load(model_path)
smoke_rows = X_test.head(5).copy()
smoke_scores = reloaded.predict_proba(smoke_rows)[:, 1]
assert len(smoke_scores) == len(smoke_rows)
assert np.isfinite(smoke_scores).all()
assert ((smoke_scores >= 0) & (smoke_scores <= 1)).all()
assert np.allclose(smoke_scores, test_scores[:5])
print('Reload smoke test passed.')
display(pd.DataFrame({
    'actual_machine_failure': y_test.head(5).to_numpy(),
    'model_score': smoke_scores,
    'predicted_failure_at_threshold': reloaded.predict(smoke_rows),
}))


# %% cell 32
from IPython.display import FileLink, display
print('Download the ZIP from the notebook output files, or use this link:')
display(FileLink(str(zip_path)))
print('Artifact location:', zip_path)
