/* Insights: cross-filtered churn analytics with auto-generated findings. */
(function () {
  "use strict";
  const { $, $$, pct, int, money, moneyK, rows } = CS;

  const FILTERS = [
    { key: "Contract", label: "Contract", opts: CS.CATS.Contract, get: (r) => r.Contract },
    { key: "Internet Service", label: "Internet", opts: CS.CATS["Internet Service"], get: (r) => r["Internet Service"] },
    { key: "tenure", label: "Tenure", opts: CS.TENURE_GROUPS, get: (r) => CS.TENURE_GROUPS[r._tg] },
    { key: "Payment Method", label: "Payment", opts: CS.CATS["Payment Method"], get: (r) => r["Payment Method"] },
    { key: "Senior Citizen", label: "Senior", opts: ["No", "Yes"], get: (r) => r["Senior Citizen"] },
  ];
  const state = {};
  CS.insights = { init, enter() {} };

  function init() {
    $("#filterbar").innerHTML =
      FILTERS.map((f) => `<label class="fgroup"><span>${f.label}</span><select data-f="${f.key}"><option value="">All</option>${f.opts.map((o) => `<option>${o}</option>`).join("")}</select></label>`).join("") +
      `<button class="reset-link" id="f-reset">Reset</button><span class="f-count" id="f-count"></span>`;
    $$("#filterbar select").forEach((s) => s.addEventListener("change", () => {
      state[s.dataset.f] = s.value;
      s.classList.toggle("set", !!s.value);
      update();
    }));
    $("#f-reset").addEventListener("click", () => {
      $$("#filterbar select").forEach((s) => { s.value = ""; s.classList.remove("set"); state[s.dataset.f] = ""; });
      update();
    });
    $("#ins-kpis").innerHTML =
      CS.kpi("Customers", "ik-n") + CS.kpi("Churn rate", "ik-rate") + CS.kpi("Customers lost", "ik-lost") +
      CS.kpi("Avg. monthly bill", "ik-bill") + CS.kpi("Monthly revenue lost", "ik-rev");
    $$("#ins-kpis .kpi").forEach((k, i) => k.style.setProperty("--d", i * 0.06 + "s"));
    update();
  }

  const filtered = () => rows.filter((r) => FILTERS.every((f) => !state[f.key] || f.get(r) === state[f.key]));

  function update() {
    const sel = filtered();
    const rate = CS.churnRate(sel);
    const lost = sel.filter((r) => r._churn);
    const any = FILTERS.some((f) => state[f.key]);
    $("#f-reset").classList.toggle("on", any);
    $("#f-count").innerHTML = `Showing <b>${int(sel.length)}</b> of ${int(rows.length)} customers`;

    CS.countTo($("#ik-n"), sel.length, int, 700);
    CS.countTo($("#ik-rate"), rate * 100, (v) => v.toFixed(1) + "%", 700);
    CS.countTo($("#ik-lost"), lost.length, int, 700);
    CS.countTo($("#ik-bill"), sel.length ? sel.reduce((s, r) => s + r["Monthly Charges"], 0) / sel.length : 0, (v) => money(v, 2), 700);
    CS.countTo($("#ik-rev"), lost.reduce((s, r) => s + r["Monthly Charges"], 0), moneyK, 700);

    findings(sel, rate);

    const o = { avg: rate };
    CS.bars($("#c-contract"), CS.rateBy(sel, (r) => r.Contract, CS.CATS.Contract), o);
    CS.bars($("#c-tenure"), CS.rateBy(sel, (r) => CS.TENURE_GROUPS[r._tg], CS.TENURE_GROUPS), o);
    CS.bars($("#c-payment"), CS.rateBy(sel, (r) => r["Payment Method"].replace(" (automatic)", " · auto"), CS.CATS["Payment Method"].map((v) => v.replace(" (automatic)", " · auto"))), o);
    CS.bars($("#c-internet"), CS.rateBy(sel, (r) => (r["Internet Service"] === "No" ? "No internet" : r["Internet Service"]), ["DSL", "Fiber optic", "No internet"]), o);
    CS.bars($("#c-addons"), CS.rateBy(sel, (r) => r._addons + (r._addons === 1 ? " service" : " services"),
      [0, 1, 2, 3, 4, 5, 6].map((k) => k + (k === 1 ? " service" : " services"))), o);
    charges(sel);
    heat(sel);
    demo(sel);
  }

  /* auto findings: riskiest and safest two-field segment, plus the model watch-list */
  function findings(sel, rate) {
    const dims = [
      ["Contract", (r) => r.Contract], ["Internet", (r) => (r["Internet Service"] === "No" ? "No internet" : r["Internet Service"])], ["Payment", (r) => r["Payment Method"]],
      ["Tenure", (r) => CS.TENURE_GROUPS[r._tg]], ["Tech support", (r) => "Tech support: " + r["Tech Support"]],
      ["Senior", (r) => (r["Senior Citizen"] === "Yes" ? "Senior" : "Non-senior")], ["Paperless", (r) => (r["Paperless Billing"] === "Yes" ? "Paperless billing" : "Paper billing")],
    ];
    const minN = Math.max(30, Math.round(sel.length * 0.03));
    let best = null, worst = null;
    for (let a = 0; a < dims.length; a++) for (let b = a + 1; b < dims.length; b++) {
      const m = new Map();
      for (const r of sel) {
        const k = dims[a][1](r) + " · " + dims[b][1](r);
        const g = m.get(k) || { n: 0, c: 0 };
        g.n++; g.c += r._churn; m.set(k, g);
      }
      for (const [k, g] of m) {
        if (g.n < minN) continue;
        const rt = g.c / g.n;
        if (!best || rt > best.rt) best = { k, rt, n: g.n };
        if (!worst || rt < worst.rt) worst = { k, rt, n: g.n };
      }
    }
    const idx = new Map(rows.map((r, i) => [r, i]));
    const watch = sel.filter((r) => !r._churn && CS.prob(idx.get(r)) >= 0.6);
    const watchRev = watch.reduce((s, r) => s + r["Monthly Charges"], 0);
    const box = $("#ins-findings");
    const first = !box.children.length;
    const card = (cls, k, v, p) => `<div class="finding ${cls}${first ? "" : " in"}" data-reveal style="--d:${first ? 0 : 0}s"><div class="f-k">${k}</div><div class="f-v">${v}</div><p>${p}</p></div>`;
    box.innerHTML =
      (best ? card("warm", "Riskiest segment", pct(best.rt), `<b>${best.k}</b> — ${(best.rt / (rate || 1)).toFixed(1)}× the average in this view (${int(best.n)} customers).`) : card("", "Riskiest segment", "–", "Not enough customers in this filter.")) +
      (worst ? card("", "Most loyal segment", pct(worst.rt), `<b>${worst.k}</b> — only ${int(Math.round(worst.rt * worst.n))} of ${int(worst.n)} customers left.`) : card("", "Most loyal segment", "–", "Not enough customers in this filter.")) +
      card("warm", "Model watch-list", int(watch.length), `active customers here score above 60% churn risk — <b>${moneyK(watchRev)}</b> of monthly revenue to protect.`);
    CS.observeReveals(box);
  }

  function charges(sel) {
    const bins = [];
    for (let b = 15; b < 120; b += 10) bins.push(b);
    const dist = (grp) => {
      const c = bins.map(() => 0);
      grp.forEach((r) => { c[Math.min(bins.length - 1, Math.floor((r["Monthly Charges"] - 15) / 10))]++; });
      return bins.map((b, i) => [b + 5, grp.length ? c[i] / grp.length : 0]);
    };
    const left = sel.filter((r) => r._churn), stay = sel.filter((r) => !r._churn);
    const a = dist(left), s = dist(stay);
    const maxY = Math.max(0.1, ...a.map((p) => p[1]), ...s.map((p) => p[1]));
    const top = Math.ceil(maxY * 10) / 10;
    CS.lineChart($("#c-charges"), {
      label: "Monthly charges distribution",
      series: [
        { name: "Churned", color: "var(--churn)", points: a, area: "color-mix(in srgb, var(--churn) 16%, transparent)" },
        { name: "Stayed", color: "var(--stay)", points: s, area: "color-mix(in srgb, var(--stay) 12%, transparent)" },
      ],
      xDomain: [15, 120], yDomain: [0, top], xTicks: [20, 40, 60, 80, 100, 120], yTicks: [0, top / 2, top],
      xFmt: (v) => "$" + v, yFmt: (v) => Math.round(v * 100) + "%", xLabel: "Monthly charges ($)",
      tipFmt: (h) => `<b>$${h[0][0] - 5}–$${h[0][0] + 5} per month</b>${pct(h[0][1])} of churned customers<br>${pct(h[1][1])} of customers who stayed`,
    });
  }

  function heat(sel) {
    const cons = CS.CATS.Contract;
    let html = `<div class="heat" style="grid-template-columns:110px repeat(4,minmax(0,1fr))"><div></div>${CS.TENURE_GROUPS.map((t) => `<div class="h-head">${t}</div>`).join("")}`;
    cons.forEach((c) => {
      html += `<div class="h-row">${c}</div>`;
      CS.TENURE_GROUPS.forEach((t, ti) => {
        const g = sel.filter((r) => r.Contract === c && r._tg === ti);
        const rt = CS.churnRate(g);
        const k = Math.round(Math.min(1, rt / 0.6) * 85);
        const txt = g.length ? pct(rt, 0) : "–";
        html += `<div class="h-cell" style="background:${g.length ? `color-mix(in srgb, var(--churn) ${k}%, var(--card-2))` : "var(--card-2)"};color:${k > 50 ? "#fff" : "var(--ink)"}"
          data-tip="<b>${c} · ${t}</b>${g.length ? `${pct(rt)} churned<br><span class='muted'>${int(g.filter((r) => r._churn).length)} of ${int(g.length)} customers</span>` : "No customers"}">${txt}</div>`;
      });
    });
    html += `</div><div class="legend"><span>0%</span><span style="flex:1;max-width:200px;height:8px;border-radius:4px;background:linear-gradient(90deg,var(--card-2),var(--churn))"></span><span>60%+ churn</span></div>`;
    $("#c-heat").innerHTML = html;
  }

  function demo(sel) {
    const traits = [["Senior Citizen", "Senior citizen"], ["Partner", "Has partner"], ["Dependents", "Has dependents"], ["Paperless Billing", "Paperless billing"], ["Phone Service", "Phone service"]];
    const el = $("#c-demo");
    if (!el.firstChild) el.innerHTML = `<div class="pairs">${traits.map(([f, l]) => `<div class="pair" data-f="${f}"><span>${l}</span><div class="p-bars">
      <div class="p-line" data-v="Yes"><span>Yes</span><div class="b-track"><div class="b-fill"></div></div><span class="p-v"></span></div>
      <div class="p-line" data-v="No"><span>No</span><div class="b-track"><div class="b-fill" style="background:var(--stay)"></div></div><span class="p-v"></span></div></div></div>`).join("")}</div>
      <div class="legend"><span><i style="background:var(--churn)"></i>Yes</span><span><i style="background:var(--stay)"></i>No</span></div>`;
    CS.whenVisible(el, () => requestAnimationFrame(() => traits.forEach(([f, l]) => {
      ["Yes", "No"].forEach((v) => {
        const g = sel.filter((r) => r[f] === v);
        const rt = CS.churnRate(g);
        const line = el.querySelector(`.pair[data-f="${f}"] .p-line[data-v="${v}"]`);
        line.querySelector(".b-fill").style.width = (g.length ? Math.min(100, (rt / 0.6) * 100) : 0) + "%";
        line.querySelector(".p-v").textContent = g.length ? pct(rt) : "–";
        line.dataset.tip = `<b>${l}: ${v}</b>${g.length ? `${pct(rt)} churned · ${int(g.length)} customers` : "No customers"}`;
      });
    })));
  }
})();
