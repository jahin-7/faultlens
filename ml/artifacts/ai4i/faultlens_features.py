"""FaultLens feature engineering. Required to load faultlens_model.joblib (v2+)."""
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
