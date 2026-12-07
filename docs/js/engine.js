/* ChurnSense in-browser inference engine.
   Re-implements the scikit-learn pipeline exactly:
   one-hot encoding (drop_first) -> StandardScaler -> GradientBoostingClassifier (log-loss).
   Trees compare in float32 like scikit-learn does, so probabilities match Python. */
(function (root) {
  "use strict";
  const M = root.CHURN_MODEL;
  const NUMERIC = ["Tenure Months", "Monthly Charges", "Total Charges"];

  // feature name -> [column, category] (null category for numeric)
  const SPEC = M.features.map((f) => {
    if (NUMERIC.includes(f)) return [f, null];
    const i = f.indexOf("_");
    return [f.slice(0, i), f.slice(i + 1)];
  });

  function vectorise(c) {
    const x = new Float64Array(SPEC.length);
    for (let j = 0; j < SPEC.length; j++) {
      const [col, cat] = SPEC[j];
      const raw = cat === null ? Number(c[col]) : String(c[col]) === cat ? 1 : 0;
      x[j] = Math.fround((raw - M.mean[j]) / M.scale[j]);
    }
    return x;
  }

  function rawScore(x) {
    let s = M.base;
    for (const t of M.trees) {
      let n = 0;
      while (t.l[n] !== -1) n = x[t.f[n]] <= t.t[n] ? t.l[n] : t.r[n];
      s += M.lr * t.v[n];
    }
    return s;
  }

  const predict = (customer) => 1 / (1 + Math.exp(-rawScore(vectorise(customer))));

  const riskLevel = (p) => (p >= 0.6 ? "High" : p >= 0.3 ? "Medium" : "Low");

  root.ChurnEngine = { predict, riskLevel, features: M.features, metrics: M.metrics };
  if (typeof module !== "undefined") module.exports = root.ChurnEngine;
})(typeof window !== "undefined" ? window : globalThis);
