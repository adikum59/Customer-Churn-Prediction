"""Export the trained model and the dataset for the ChurnSense website (docs/).

The website runs the Gradient Boosting model directly in the browser, so it needs no server.
This script writes two small JavaScript files the site loads:

  docs/assets/model.js  - scaler parameters, the 100 decision trees, test-set scores and metrics
  docs/assets/data.js   - the cleaned dataset in a compact column format (for the live insights)

Run after train_model.py:   python export_web_assets.py
"""
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "docs" / "assets"
OUT.mkdir(parents=True, exist_ok=True)
TARGET = "Churn Value"

model = joblib.load(ROOT / "customer_churn_model.pkl")
scaler = joblib.load(ROOT / "scaler.pkl")
features = joblib.load(ROOT / "feature_names.pkl")
metrics = json.loads((ROOT / "model_metrics.json").read_text())
df = pd.read_csv(ROOT / "customer_churn_cleaned.csv")

# ---------- model ----------
trees = []
for est in model.estimators_[:, 0]:
    t = est.tree_
    trees.append({
        "l": t.children_left.tolist(),
        "r": t.children_right.tolist(),
        "f": t.feature.tolist(),
        "t": [float(x) for x in t.threshold],
        "v": [round(float(x), 10) for x in t.value[:, 0, 0]],
    })
X_all = pd.get_dummies(df.drop(TARGET, axis=1), drop_first=True).reindex(columns=features, fill_value=0).astype(float)
base = float(model._raw_predict_init(scaler.transform(X_all.iloc[:1]))[0, 0])

# test-set probabilities (same split as training) for the live threshold explorer
X_train, X_test, y_train, y_test = train_test_split(X_all, df[TARGET], test_size=0.20, random_state=42,
                                                    stratify=df[TARGET])
test_prob = model.predict_proba(scaler.transform(X_test))[:, 1]

# sample rows + expected probabilities so the site's engine can be checked against Python
check_idx = list(range(0, len(df), 351))[:20]
check_prob = model.predict_proba(scaler.transform(X_all.iloc[check_idx]))[:, 1]

model_js = {
    "features": features,
    "mean": scaler.mean_.tolist(),
    "scale": scaler.scale_.tolist(),
    "lr": float(model.learning_rate),
    "base": base,
    "trees": trees,
    "metrics": {k: metrics[k] for k in ("model", "sklearn_version", "train_rows", "test_rows", "accuracy",
                                        "precision", "recall", "f1", "roc_auc", "confusion_matrix",
                                        "roc_curve", "feature_importance")},
    "test": {"p": [float(p) for p in test_prob], "y": y_test.astype(int).tolist()},
    "check": {"rows": check_idx, "p": [float(p) for p in check_prob]},
}
(OUT / "model.js").write_text("window.CHURN_MODEL=" + json.dumps(model_js, separators=(",", ":")) + ";\n",
                              encoding="utf-8")

# ---------- data (compact columns: one character per category code) ----------
cols = {}
for c in df.columns:
    if c == TARGET:
        continue
    if pd.api.types.is_numeric_dtype(df[c]):
        vals = df[c].round(2).tolist()
        cols[c] = {"type": "num", "values": [int(v) if float(v).is_integer() else v for v in vals]}
    else:
        cats = sorted(df[c].astype(str).unique().tolist())
        code = {v: i for i, v in enumerate(cats)}
        cols[c] = {"type": "cat", "cats": cats, "codes": "".join(str(code[v]) for v in df[c].astype(str))}
data_js = {"n": len(df), "churn": "".join(str(int(v)) for v in df[TARGET]), "cols": cols}
(OUT / "data.js").write_text("window.CHURN_DATA=" + json.dumps(data_js, separators=(",", ":")) + ";\n",
                             encoding="utf-8")

for f in ("model.js", "data.js"):
    print(f, round((OUT / f).stat().st_size / 1024), "KB")
print("base log-odds", round(base, 4), "| trees", len(trees))
