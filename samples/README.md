# Synthetic demo files

Three made-up 10,000-row files for showing **Analyze data → Upload CSV**. They are generated, not real machines and not rows from AI4I 2020. They follow the dataset's published generation pattern: air temperature as a slow random walk around 300 K, process temperature about 10 K above it, torque around 40 Nm, speed falling as torque rises, and tool wear building up until the tool is changed.

| File | Story | Flagged by faultlens-0.3.0 |
| --- | --- | --- |
| `1_steady_plant_10k.csv` | Normal loads, tools changed early | 150 of 10,000 (1.5%) |
| `2_mixed_shift_10k.csv` | Typical mix, close to the dataset's own spread | 464 of 10,000 (4.6%) |
| `3_hot_overloaded_line_10k.csv` | Hot bay, heavy cuts, worn tools; 12 rows deliberately broken | 1,930 of 9,988 valid (19.3%), 12 errors |

Suggested order in a demo: 1 → 2 → 3, so the chart moves right and the flagged count climbs. In file 3, point out the "rows not scored" panel: bad rows are reported, not silently dropped.
