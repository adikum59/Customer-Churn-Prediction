"""Train the churn model exactly as in Model.ipynb and save the artefacts the app needs.

Run:  python train_model.py
Creates: customer_churn_model.pkl, scaler.pkl, feature_names.pkl, model_metrics.json
Re-running this with the scikit-learn version in requirements.txt keeps the pickles loadable on the server.
"""
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score, precision_score, recall_score,
                             roc_auc_score, roc_curve)
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent
TARGET = "Churn Value"

df = pd.read_csv(ROOT / "customer_churn_cleaned.csv")
X = pd.get_dummies(df.drop(TARGET, axis=1), drop_first=True)
y = df[TARGET]

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.20, random_state=42, stratify=y)

scaler = StandardScaler()
X_train_s = scaler.fit_transform(X_train)
X_test_s = scaler.transform(X_test)

model = GradientBoostingClassifier(random_state=42)
model.fit(X_train_s, y_train)

y_pred = model.predict(X_test_s)
y_prob = model.predict_proba(X_test_s)[:, 1]
fpr, tpr, _ = roc_curve(y_test, y_prob)

metrics = {
    "model": "Gradient Boosting Classifier",
    "sklearn_version": sklearn.__version__,
    "train_rows": int(len(X_train)),
    "test_rows": int(len(X_test)),
    "accuracy": accuracy_score(y_test, y_pred),
    "precision": precision_score(y_test, y_pred),
    "recall": recall_score(y_test, y_pred),
    "f1": f1_score(y_test, y_pred),
    "roc_auc": roc_auc_score(y_test, y_prob),
    "confusion_matrix": confusion_matrix(y_test, y_pred).tolist(),
    "roc_curve": {"fpr": np.round(fpr, 4).tolist(), "tpr": np.round(tpr, 4).tolist()},
    "feature_importance": dict(sorted(zip(X.columns, model.feature_importances_.round(5).tolist()),
                                      key=lambda kv: -kv[1])),
}

joblib.dump(model, ROOT / "customer_churn_model.pkl")
joblib.dump(scaler, ROOT / "scaler.pkl")
joblib.dump(X.columns.tolist(), ROOT / "feature_names.pkl")
(ROOT / "model_metrics.json").write_text(json.dumps(metrics, indent=2))

for k in ("accuracy", "precision", "recall", "f1", "roc_auc"):
    print(f"{k:10s} {metrics[k]:.4f}")
print("confusion matrix", metrics["confusion_matrix"])
