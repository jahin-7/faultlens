# FaultLens training pipeline: AI4I 2020 · v1 baseline
# Exported from notebooks/faultlens_ai4i_v1.ipynb (the notebook that was run on Kaggle). Same code, cell by cell;
# markdown cells are kept as comments and notebook-only lines (%pip, !) are commented out.
#
# Run from this folder:  python ai4i_v1_baseline.py
# Install first:         pip install -r requirements.txt
# Outputs go to ./faultlens_training_output/ (on Kaggle they went to /kaggle/working).

try:  # notebooks have display(); in a plain script it just prints
    display  # noqa: B018
except NameError:
    display = print



# # FaultLens — AI4I Predictive Maintenance Model Training
#
# **Purpose:** Train and evaluate actual machine-failure classifiers for FaultLens using the official UCI AI4I 2020 dataset.
#
# **Environment:** Kaggle Notebook (CPU, no accelerator). This notebook also works in Google Colab.
#
# **Expected runtime:** Small tabular ML workflow; a GPU is not required.
#
# **Dataset:** 10,000 rows; synthetic benchmark data. This is a row-level machine-failure classification experiment, not a remaining-useful-life or verified early-warning model.
#
# **Outputs:** `faultlens_model.joblib`, `metadata.json`, evaluation metrics, model comparison, plots and `faultlens_training_artifacts.zip`.
#
# Run all cells from top to bottom. The notebook deliberately uses a train/validation/test split so model selection and threshold tuning do not touch the final test set.


# ## 1. Environment setup
#
# In Kaggle, set **Accelerator = None** (CPU). Enable Internet if the notebook settings allow it, because the first data-loading option downloads the official UCI dataset. If Internet is unavailable, add the official CSV as a notebook input and the fallback loader will find it.


# %% cell 3
# %pip -q install ucimlrepo joblib  # notebook-only


# %% cell 4
import json
import os
import shutil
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
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier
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
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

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


# ## 4. Leakage-safe train / validation / test split
#
# Use a stratified **70% train / 15% validation / 15% test** split with seed 42. Fit preprocessing and classifiers on training data only. Use the validation set to compare candidate models and choose a decision threshold. Do not tune model settings or thresholds on the final test set.


# %% cell 11
X = df[FEATURES].copy()
y = df[TARGET].astype(int).copy()

X_train, X_temp, y_train, y_temp = train_test_split(
    X, y, test_size=0.30, random_state=RANDOM_STATE, stratify=y
)
X_val, X_test, y_val, y_test = train_test_split(
    X_temp, y_temp, test_size=0.50, random_state=RANDOM_STATE, stratify=y_temp
)

for split_name, split_y in [('train', y_train), ('validation', y_val), ('test', y_test)]:
    print(f'{split_name:10s}: n={len(split_y):5d}, positives={int(split_y.sum()):4d}, '
          f'positive_rate={split_y.mean():.4%}')

assert len(X_train) + len(X_val) + len(X_test) == len(X)
assert set(X_train.columns) == set(FEATURES)


# ## 5. Train and compare actual ML models
#
# The target is rare, so use class-weighted Logistic Regression, Random Forest and Extra Trees. The dummy classifier is a no-skill baseline. The preprocessing pipeline is fitted independently inside each model pipeline.


# %% cell 13
try:
    one_hot = OneHotEncoder(handle_unknown='ignore', sparse_output=False)
except TypeError:  # Compatibility with older scikit-learn versions.
    one_hot = OneHotEncoder(handle_unknown='ignore', sparse=False)

numeric_features = FEATURES[1:]
preprocessor = ColumnTransformer(
    transformers=[
        ('categorical', Pipeline([
            ('imputer', SimpleImputer(strategy='most_frequent')),
            ('onehot', one_hot),
        ]), ['Type']),
        ('numeric', Pipeline([
            ('imputer', SimpleImputer(strategy='median')),
            ('scaler', StandardScaler()),
        ]), numeric_features),
    ],
    remainder='drop',
)

candidate_estimators = {
    'Dummy baseline': DummyClassifier(strategy='most_frequent'),
    'Logistic Regression (balanced)': LogisticRegression(
        max_iter=2000, class_weight='balanced', solver='liblinear', random_state=RANDOM_STATE
    ),
    'Random Forest (balanced)': RandomForestClassifier(
        n_estimators=300, max_features='sqrt', min_samples_leaf=2,
        class_weight='balanced_subsample', n_jobs=-1, random_state=RANDOM_STATE
    ),
    'Extra Trees (balanced)': ExtraTreesClassifier(
        n_estimators=300, max_features='sqrt', min_samples_leaf=2,
        class_weight='balanced', n_jobs=-1, random_state=RANDOM_STATE
    ),
}

fitted_models = {}
for name, estimator in candidate_estimators.items():
    print(f'Training: {name}')
    pipe = Pipeline([
        ('preprocessor', clone(preprocessor)),
        ('classifier', clone(estimator)),
    ])
    pipe.fit(X_train, y_train)
    fitted_models[name] = pipe
print('Training complete:', list(fitted_models))


# ## 6. Validation comparison and threshold selection
#
# Select the non-dummy candidate with the highest validation Average Precision (area under the precision-recall curve). For each non-dummy model, choose the threshold that maximizes validation F2, which weights recall more heavily than precision. The threshold is an operating choice, not a universal industrial safety limit.


# %% cell 15
def positive_scores(estimator, X_part):
    classes = list(estimator.named_steps['classifier'].classes_)
    positive_index = classes.index(1)
    return estimator.predict_proba(X_part)[:, positive_index]


def choose_threshold_for_f2(y_true, scores):
    candidates = np.unique(np.concatenate([np.linspace(0.01, 0.99, 199), scores]))
    best = {'threshold': 0.5, 'f2': -1.0, 'precision': 0.0, 'recall': 0.0}
    for threshold in candidates:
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

validation_rows = []
selected_thresholds = {}
validation_scores = {}
for name, model in fitted_models.items():
    scores = positive_scores(model, X_val)
    validation_scores[name] = scores
    if name == 'Dummy baseline':
        threshold = 0.5
    else:
        threshold = choose_threshold_for_f2(y_val, scores)['threshold']
    selected_thresholds[name] = threshold
    row = {'model': name, 'threshold': threshold}
    row.update(metrics_at_threshold(y_val, scores, threshold))
    validation_rows.append(row)

validation_results = pd.DataFrame(validation_rows).sort_values(
    ['average_precision', 'f2'], ascending=False
).reset_index(drop=True)
display(validation_results.style.format({c: '{:.4f}' for c in validation_results.columns if c != 'model'}))
validation_results.to_csv(OUTPUT_DIR / 'model_comparison_validation.csv', index=False)

non_dummy = validation_results[validation_results['model'] != 'Dummy baseline']
if non_dummy.empty:
    raise RuntimeError('No trained candidate model available for selection.')
BEST_MODEL_NAME = str(non_dummy.iloc[0]['model'])
BEST_THRESHOLD = float(selected_thresholds[BEST_MODEL_NAME])
BEST_MODEL = fitted_models[BEST_MODEL_NAME]
print('Selected by validation Average Precision:', BEST_MODEL_NAME)
print('Selected validation F2 threshold:', BEST_THRESHOLD)


# ## 7. Final held-out test evaluation
#
# The test set was not used to fit the models, select a model or tune the threshold. Evaluate the selected candidate once using the frozen threshold. These values are the project's final internal holdout results, not proof of performance on real factory machines.


# %% cell 17
test_scores = positive_scores(BEST_MODEL, X_test)
test_metrics = metrics_at_threshold(y_test, test_scores, BEST_THRESHOLD)
test_predictions = (test_scores >= BEST_THRESHOLD).astype(int)
cm = confusion_matrix(y_test, test_predictions, labels=[0, 1])

print('FINAL HELD-OUT TEST RESULTS')
print('Selected model:', BEST_MODEL_NAME)
print('Frozen threshold:', BEST_THRESHOLD)
for metric_name, value in test_metrics.items():
    print(f'{metric_name:20s}: {value:.4f}')
print('Confusion matrix [[TN, FP], [FN, TP]]:')
print(cm)
print('\nClassification report:')
print(classification_report(y_test, test_predictions, digits=4, zero_division=0))

with open(OUTPUT_DIR / 'classification_report.txt', 'w') as f:
    f.write(classification_report(y_test, test_predictions, digits=4, zero_division=0))

fig, ax = plt.subplots(figsize=(5, 4))
ConfusionMatrixDisplay(confusion_matrix=cm, display_labels=['No failure', 'Failure']).plot(
    ax=ax, cmap='Blues', colorbar=False
)
ax.set_title('Held-out test confusion matrix')
plt.tight_layout()
plt.savefig(OUTPUT_DIR / 'confusion_matrix.png', dpi=160)
plt.show()

fig, ax = plt.subplots(figsize=(6, 5))
PrecisionRecallDisplay.from_predictions(y_test, test_scores, ax=ax, name=BEST_MODEL_NAME)
ax.set_title('Held-out test precision-recall curve')
plt.tight_layout()
plt.savefig(OUTPUT_DIR / 'precision_recall_curve.png', dpi=160)
plt.show()

fig, ax = plt.subplots(figsize=(6, 5))
RocCurveDisplay.from_predictions(y_test, test_scores, ax=ax, name=BEST_MODEL_NAME)
ax.set_title('Held-out test ROC curve')
plt.tight_layout()
plt.savefig(OUTPUT_DIR / 'roc_curve.png', dpi=160)
plt.show()


# ## 8. Model-agnostic feature importance
#
# Permutation importance is computed on the held-out test split using Average Precision as the scoring metric. It indicates which features most affect this model's test-set score; it does not establish causation.


# %% cell 19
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


# ## 9. Save trained model, evaluation metadata and artifact package
#
# The saved pipeline contains both preprocessing and the classifier. The API must use the exact feature order below. The reported model score is a classifier-estimated score; it is not claimed to be a calibrated probability unless a separate calibration experiment is performed.


# %% cell 21
MODEL_VERSION = 'faultlens-0.1.0'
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
    'task': 'row-level binary machine-failure classification',
    'target': TARGET,
    'features': FEATURES,
    'random_state': RANDOM_STATE,
    'split': {'train': 0.70, 'validation': 0.15, 'test': 0.15, 'stratified': True},
    'model_selection_metric': 'validation average_precision',
    'threshold_selection_metric': 'validation F2',
    'decision_threshold': BEST_THRESHOLD,
    'test_metrics': test_metrics,
    'test_confusion_matrix_tn_fp_fn_tp': cm.ravel().tolist(),
    'train_rows': int(len(X_train)),
    'validation_rows': int(len(X_val)),
    'test_rows': int(len(X_test)),
    'positive_rate_full_dataset': float(y.mean()),
    'trained_at_utc': datetime.now(timezone.utc).isoformat(),
    'python_note': 'Record environment versions in the notebook output; use compatible scikit-learn when loading joblib.',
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
            y_test, test_predictions, output_dict=True, zero_division=0
        ),
    }, f, indent=2)

(OUTPUT_DIR / 'ARTIFACT_README.txt').write_text(
    'FaultLens training artifacts\n'
    '===========================\n'
    f'Model: {BEST_MODEL_NAME}\n'
    f'Model version: {MODEL_VERSION}\n'
    f'Decision threshold: {BEST_THRESHOLD:.6f}\n'
    'The dataset is synthetic. This artifact performs row-level classification only.\n'
    'Load faultlens_model.joblib with joblib and pass a DataFrame with metadata.json feature names.\n'
)

zip_path = WORK_ROOT / 'faultlens_training_artifacts.zip'
if zip_path.exists():
    zip_path.unlink()
with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
    for path in OUTPUT_DIR.rglob('*'):
        if path.is_file():
            zf.write(path, arcname=path.relative_to(OUTPUT_DIR))

print('Saved model:', model_path)
print('Saved metadata:', OUTPUT_DIR / 'metadata.json')
print('Artifact ZIP:', zip_path)
print('ZIP size (MB):', round(zip_path.stat().st_size / (1024 * 1024), 3))


# ## 10. Verify that the saved model reloads and predicts
#
# This final smoke test checks that the exported artifact can be reloaded and produces one score per input row in the expected range.


# %% cell 23
reloaded = joblib.load(model_path)
smoke_rows = X_test.head(5).copy()
smoke_scores = positive_scores(reloaded, smoke_rows)
assert len(smoke_scores) == len(smoke_rows)
assert np.isfinite(smoke_scores).all()
assert ((smoke_scores >= 0) & (smoke_scores <= 1)).all()
print('Reload smoke test passed.')
display(pd.DataFrame({
    'actual_machine_failure': y_test.head(5).to_numpy(),
    'model_score': smoke_scores,
    'predicted_failure_at_threshold': (smoke_scores >= BEST_THRESHOLD).astype(int),
}))


# %% cell 24
from IPython.display import FileLink, display
print('Download the ZIP from the notebook output files, or use this link:')
display(FileLink(str(zip_path)))
print('Artifact location:', zip_path)
