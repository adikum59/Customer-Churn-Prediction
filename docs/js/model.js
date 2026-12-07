/* Model: metrics, live threshold explorer, ROC, grouped feature importance. */
(function () {
  "use strict";
  const { $, $$, pct, int } = CS;
  const MM = window.CHURN_MODEL;
  const M = MM.metrics, T = MM.test;

  CS.modelView = { init, enter() { const r = $("#roc"); r._render && r._render(); } };

  function init() {
    const rings = [
      ["Accuracy", M.accuracy, "Share of all test customers classified correctly"],
      ["Precision", M.precision, "Of customers flagged as churners, how many really left"],
      ["Recall", M.recall, "Of customers who left, how many the model caught"],
      ["F1 score", M.f1, "Balance of precision and recall"],
      ["ROC-AUC", M.roc_auc, "Ranking quality across every threshold (1.0 = perfect)"],
    ];
    $("#metric-rings").innerHTML = rings.map(([l, v, d], i) => `<div class="card metric-card" data-reveal style="--d:${i * 0.07}s">
      <div class="ring"><svg viewBox="0 0 92 92"><circle class="r-bg" cx="46" cy="46" r="40"/><circle class="r-fg" cx="46" cy="46" r="40" data-v="${v}"/></svg>
      <div class="r-num">${l === "ROC-AUC" ? v.toFixed(3) : Math.round(v * 100) + "%"}</div></div><b>${l}</b><p>${d}</p></div>`).join("");
    CS.whenVisible($("#metric-rings"), () => setTimeout(() => $$("#metric-rings .r-fg").forEach((c) => (c.style.strokeDashoffset = 251.3 * (1 - +c.dataset.v))), 250));

    const thr = $("#thr");
    thr.addEventListener("input", () => threshold(+thr.value));
    threshold(0.5);
    importance();
    specs();
  }

  function stats(t) {
    let tp = 0, fp = 0, tn = 0, fn = 0;
    T.p.forEach((p, i) => { const y = T.y[i], pr = p >= t ? 1 : 0; if (pr && y) tp++; else if (pr) fp++; else if (y) fn++; else tn++; });
    const precision = tp + fp ? tp / (tp + fp) : 0, recall = tp + fn ? tp / (tp + fn) : 0;
    return { tp, fp, tn, fn, precision, recall, f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0,
      acc: (tp + tn) / T.p.length, fpr: fp + tn ? fp / (fp + tn) : 0 };
  }

  function threshold(t) {
    const s = stats(t);
    $("#thr-value").textContent = t.toFixed(2);
    $("#thr").style.setProperty("--p", ((t - 0.05) / 0.9) * 100 + "%");
    $("#thr-metrics").innerHTML = [["Accuracy", s.acc], ["Precision", s.precision], ["Recall", s.recall], ["F1", s.f1]]
      .map(([l, v]) => `<div><b>${pct(v, 1)}</b><span>${l}</span></div>`).join("");
    const total = T.p.length;
    const cell = (n, lab, good) => `<div class="cm-cell" style="background:color-mix(in srgb, ${good ? "var(--stay)" : "var(--churn)"} ${Math.round(12 + (n / total) * 120)}%, var(--card-2))"
      data-tip="<b>${lab}</b>${int(n)} customers (${pct(n / total)})"><div><b>${int(n)}</b><span>${lab}</span></div></div>`;
    $("#cm").innerHTML = `<div></div><div class="cm-h">Predicted: stay</div><div class="cm-h">Predicted: churn</div>
      <div class="cm-h">Actually stayed</div>${cell(s.tn, "Correct — stayed", true)}${cell(s.fp, "False alarm", false)}
      <div class="cm-h">Actually churned</div>${cell(s.fn, "Missed churner", false)}${cell(s.tp, "Caught churner", true)}`;
    const alerts = s.tp + s.fp;
    $("#thr-callout").innerHTML = `At <b>${t.toFixed(2)}</b> the model flags <b>${int(alerts)}</b> customers and catches <b>${pct(s.recall, 0)}</b> of the ${int(s.tp + s.fn)} who actually left. ${
      alerts ? `About <b>${Math.max(1, Math.round((s.fp / alerts) * 10))} in 10</b> alerts would be false alarms.` : ""} ${
      t < 0.4 ? "A low threshold suits cheap retention offers." : t > 0.6 ? "A high threshold suits expensive offers — fewer, surer targets." : ""}`;
    roc(s);
  }

  function roc(s) {
    const pts = M.roc_curve.fpr.map((x, i) => [x, M.roc_curve.tpr[i]]);
    CS.lineChart($("#roc"), {
      label: "ROC curve", height: 300,
      series: [{ name: "ROC", color: "var(--brand)", points: pts, area: "url(#rocGrad)" }],
      xDomain: [0, 1], yDomain: [0, 1], xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [0, 0.25, 0.5, 0.75, 1],
      xFmt: (v) => v.toFixed(2), yFmt: (v) => v.toFixed(2), xLabel: "False-positive rate", diagonal: true,
      marker: { x: s.fpr, y: s.recall, label: `AUC ${M.roc_auc.toFixed(3)}` },
      tipFmt: (h) => `<b>False-positive rate ${pct(h[0][0], 0)}</b>True-positive rate ${pct(h[0][1], 0)}`,
    });
  }

  function importance() {
    const g = {};
    for (const [f, v] of Object.entries(M.feature_importance)) {
      const base = ["Tenure Months", "Monthly Charges", "Total Charges"].includes(f) ? f : f.slice(0, f.indexOf("_"));
      g[base] = (g[base] || 0) + v;
    }
    const items = Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 10)
      .map(([k, v]) => ({ label: k, rate: v, n: 1, churned: 0 }));
    const el = $("#importance");
    CS.bars(el, items, { cls: "tall", max: items[0].rate * 1.05, valueFmt: (d) => pct(d.rate, 1), color: "var(--brand)" });
    $$(".bar-row", el).forEach((r, i) => (r.dataset.tip = `<b>${items[i].label}</b>${pct(items[i].rate, 1)} of the model's total importance`));
  }

  function specs() {
    const list = [
      ["Algorithm", "Gradient Boosting Classifier"], ["Trees", "100 · depth 3 · learning rate 0.1"],
      ["Training rows", int(M.train_rows)], ["Test rows", int(M.test_rows) + " (stratified 20%)"],
      ["Input fields", "19 → 30 one-hot features"], ["Pre-processing", "One-hot encoding + StandardScaler"],
      ["Trained with", "scikit-learn " + M.sklearn_version], ["Runs on", "Your browser (exported trees, exact match)"],
    ];
    $("#model-specs").innerHTML = list.map(([a, b]) => `<div class="spec"><span>${a}</span><b>${b}</b></div>`).join("");
    const D = window.CHURN_DATA;
    $("#about-data").innerHTML = [
      ["Customers", int(D.n)], ["Input fields", "19 (16 categorical, 3 numeric)"], ["Target", "Churn Value (1 = left)"],
      ["Churned", int(CS.rows.filter((r) => r._churn).length) + " (" + pct(CS.churnRate(CS.rows)) + ")"], ["Source", "IBM Telco Customer Churn"],
    ].map(([a, b]) => `<div class="spec"><span>${a}</span><b>${b}</b></div>`).join("");
  }
})();
