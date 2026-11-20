FaultLens training artifacts (v3)
================================
Model: Soft-vote ensemble (RF leaf=2 feat=0.5 + HGB lr=0.05 leaves=15)
Model version: faultlens-0.3.0
Decision threshold (calibrated scale): 0.482275
predict_proba returns calibrated probabilities (Platt scaling).
The dataset is synthetic. This artifact performs row-level classification only.
Put faultlens_features.py on the Python path, then load faultlens_model.joblib with joblib
and pass a DataFrame with the six raw feature columns listed in metadata.json.
