"""FaultLens telemetry feature engineering for the Azure Predictive Maintenance model."""
import numpy as np
import pandas as pd

SENSORS = ['volt', 'rotate', 'pressure', 'vibration']
WINDOWS_HOURS = [3, 24]
ERROR_TYPES = ['error1', 'error2', 'error3', 'error4', 'error5']
COMPONENTS = ['comp1', 'comp2', 'comp3', 'comp4']


def feature_columns():
    cols = [f'{s}_{stat}_{w}h' for w in WINDOWS_HOURS for s in SENSORS for stat in ('mean', 'std')]
    cols += [f'{e}_count_24h' for e in ERROR_TYPES]
    cols += [f'days_since_{c}' for c in COMPONENTS]
    cols += ['age', 'model']
    return cols


def build_features(telemetry, errors, maint, machines, sample_every_hours=3):
    tel = telemetry.sort_values(['machineID', 'datetime']).reset_index(drop=True)
    feats = tel[['datetime', 'machineID']].copy()
    grouped = tel.groupby('machineID')
    for w in WINDOWS_HOURS:
        for s in SENSORS:
            rolling = grouped[s].rolling(w, min_periods=w)
            feats[f'{s}_mean_{w}h'] = rolling.mean().reset_index(level=0, drop=True)
            feats[f'{s}_std_{w}h'] = rolling.std().reset_index(level=0, drop=True)

    err = errors.assign(n=1).pivot_table(index=['datetime', 'machineID'], columns='errorID',
                                         values='n', aggfunc='sum', fill_value=0)
    err = err.reindex(columns=ERROR_TYPES, fill_value=0).reset_index()
    hourly_err = tel[['datetime', 'machineID']].merge(err, on=['datetime', 'machineID'], how='left')
    hourly_err[ERROR_TYPES] = hourly_err[ERROR_TYPES].fillna(0)
    err_grouped = hourly_err.groupby('machineID')
    for e in ERROR_TYPES:
        feats[f'{e}_count_24h'] = (err_grouped[e].rolling(24, min_periods=24).sum()
                                   .reset_index(level=0, drop=True))

    base = feats[['datetime', 'machineID']].copy()
    base['_order'] = np.arange(len(base))
    base = base.sort_values('datetime')
    for c in COMPONENTS:
        last = (maint.loc[maint['comp'] == c, ['datetime', 'machineID']]
                .rename(columns={'datetime': '_last'}).sort_values('_last'))
        merged = pd.merge_asof(base, last, left_on='datetime', right_on='_last', by='machineID',
                               direction='backward', allow_exact_matches=False)
        days = (merged['datetime'] - merged['_last']).dt.total_seconds() / 86400.0
        feats.loc[merged['_order'].to_numpy(), f'days_since_{c}'] = days.to_numpy()

    feats = feats.merge(machines[['machineID', 'model', 'age']], on='machineID', how='left')
    feats = feats[feats['datetime'].dt.hour % sample_every_hours == 0]
    window_cols = [f'{s}_mean_24h' for s in SENSORS]
    feats = feats.dropna(subset=window_cols).reset_index(drop=True)
    return feats


def add_labels(feats, failures, horizon_hours=24):
    base = feats[['datetime', 'machineID']].copy()
    base['_order'] = np.arange(len(base))
    nxt = (failures[['datetime', 'machineID', 'failure']]
           .rename(columns={'datetime': 'next_failure_time', 'failure': 'next_failure_comp'})
           .sort_values('next_failure_time'))
    merged = pd.merge_asof(base.sort_values('datetime'), nxt, left_on='datetime',
                           right_on='next_failure_time', by='machineID',
                           direction='forward', allow_exact_matches=False)
    merged = merged.sort_values('_order')
    hours_to_failure = (merged['next_failure_time'] - merged['datetime']).dt.total_seconds() / 3600.0
    out = feats.copy()
    out['hours_to_next_failure'] = hours_to_failure.to_numpy()
    out['next_failure_comp'] = merged['next_failure_comp'].to_numpy()
    out['failure_within_24h'] = (out['hours_to_next_failure'] <= horizon_hours).astype(int)
    return out
