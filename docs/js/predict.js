/* Predict: live single-customer scoring with what-if retention actions. */
(function () {
  "use strict";
  const { $, $$, h, pct, int, money, rows } = CS;

  const PAY = [
    { v: "Electronic check", l: "E-check" }, { v: "Mailed check", l: "Mailed check" },
    { v: "Bank transfer (automatic)", l: "Bank transfer" }, { v: "Credit card (automatic)", l: "Credit card" },
  ];
  const ADDON_LABEL = { "Online Security": "Online security", "Online Backup": "Online backup", "Device Protection": "Device protection",
    "Tech Support": "Tech support", "Streaming TV": "Streaming TV", "Streaming Movies": "Streaming movies" };

  const BASE = {
    Gender: "Female", "Senior Citizen": "No", Partner: "No", Dependents: "No", "Tenure Months": 12, "Phone Service": "Yes",
    "Multiple Lines": "No", "Internet Service": "DSL", "Online Security": "No", "Online Backup": "No", "Device Protection": "No",
    "Tech Support": "No", "Streaming TV": "No", "Streaming Movies": "No", Contract: "Month-to-month", "Paperless Billing": "Yes",
    "Payment Method": "Electronic check", "Monthly Charges": 65, "Total Charges": 780,
  };
  const PRESETS = [
    { id: "new", icon: "🔥", name: "New fiber user", sub: "3 months · month-to-month", c: { "Tenure Months": 3, "Internet Service": "Fiber optic", "Streaming TV": "Yes", "Monthly Charges": 89.85, "Payment Method": "Electronic check" } },
    { id: "family", icon: "🏡", name: "Loyal family", sub: "5 years · two-year contract", c: { Partner: "Yes", Dependents: "Yes", "Tenure Months": 64, Contract: "Two year", "Online Security": "Yes", "Online Backup": "Yes", "Device Protection": "Yes", "Tech Support": "Yes", "Multiple Lines": "Yes", "Payment Method": "Credit card (automatic)", "Paperless Billing": "No", "Monthly Charges": 79.4 } },
    { id: "senior", icon: "📺", name: "Senior streamer", sub: "14 months · fiber + streaming", c: { Gender: "Male", "Senior Citizen": "Yes", "Tenure Months": 14, "Internet Service": "Fiber optic", "Streaming TV": "Yes", "Streaming Movies": "Yes", "Multiple Lines": "Yes", "Monthly Charges": 104.5 } },
    { id: "phone", icon: "📞", name: "Phone-only saver", sub: "3 years · no internet", c: { Gender: "Male", Partner: "Yes", "Tenure Months": 38, "Internet Service": "No", Contract: "One year", "Payment Method": "Mailed check", "Paperless Billing": "No", "Monthly Charges": 20.15 } },
    { id: "mid", icon: "🧭", name: "Undecided switcher", sub: "22 months · DSL", c: { "Tenure Months": 22, Contract: "One year", "Online Backup": "Yes", "Tech Support": "No", "Streaming Movies": "Yes", "Payment Method": "Bank transfer (automatic)", "Monthly Charges": 64.3 } },
  ];

  let cust = {}, autoTotal = true, raf = 0;
  CS.predictView = { init, enter };

  /* ---------- form building ---------- */
  const seg = (field, opts) => `<div class="seg${field === "Payment Method" ? " pay" : ""}" data-field="${field}"><span class="seg-pill"></span>${opts.map((o) => {
    const v = typeof o === "string" ? o : o.v, l = typeof o === "string" ? o : o.l;
    return `<button type="button" data-v="${CS.esc(v)}" title="${CS.esc(v)}">${l}</button>`;
  }).join("")}</div>`;
  const field = (label, inner, cls = "") => `<div class="field ${cls}"><label>${label}</label>${inner}</div>`;
  const check = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>';

  function init() {
    $("#presets").innerHTML = PRESETS.map((p) => `<button class="preset" data-p="${p.id}"><span class="pa">${p.icon}</span><span><b>${p.name}</b><small>${p.sub}</small></span></button>`).join("");
    $$("#presets .preset").forEach((b) => b.addEventListener("click", () => loadPreset(b.dataset.p)));

    $("#form-col").innerHTML = `
      <div class="card form-card" data-reveal="left" style="--d:.15s"><h3><span class="n">1</span>Customer profile</h3>
        <div class="fields">
          ${field("Gender", seg("Gender", ["Female", "Male"]))}
          ${field("Senior citizen", seg("Senior Citizen", ["No", "Yes"]))}
          ${field("Partner", seg("Partner", ["No", "Yes"]))}
          ${field("Dependents", seg("Dependents", ["No", "Yes"]))}
        </div></div>
      <div class="card form-card" data-reveal="left" style="--d:.22s"><h3><span class="n">2</span>Account &amp; billing</h3>
        <div class="fields">
          ${field('Tenure <span class="val" id="v-tenure"></span>', `<input type="range" id="in-tenure" min="0" max="72" step="1" aria-label="Tenure in months">`, "full")}
          ${field("Contract", seg("Contract", [{ v: "Month-to-month", l: "Monthly" }, { v: "One year", l: "1 year" }, { v: "Two year", l: "2 years" }]), "full")}
          ${field('Monthly charges <span class="val" id="v-monthly"></span>', `<input type="range" id="in-monthly" min="18" max="120" step="0.05" aria-label="Monthly charges">`, "full")}
          ${field("Total charges", `<input class="text-input num" id="in-total" type="number" min="0" step="0.01" aria-label="Total charges">
            <label class="switch"><input type="checkbox" id="in-auto" checked><i></i>Estimate from tenure × monthly charges</label>`)}
          ${field("Paperless billing", seg("Paperless Billing", ["No", "Yes"]))}
          ${field("Payment method", seg("Payment Method", PAY) , "full")}
        </div></div>
      <div class="card form-card" data-reveal="left" style="--d:.29s"><h3><span class="n">3</span>Services</h3>
        <div class="fields">
          ${field("Phone service", seg("Phone Service", ["No", "Yes"]))}
          ${field("Multiple lines", seg("Multiple Lines", ["No", "Yes"]))}
          ${field("Internet service", seg("Internet Service", [{ v: "DSL", l: "DSL" }, { v: "Fiber optic", l: "Fiber" }, { v: "No", l: "None" }]), "full")}
          ${field("Add-ons", `<div class="addons">${CS.ADDONS.map((a) => `<button type="button" class="addon" data-addon="${a}"><span class="chk">${check}</span>${ADDON_LABEL[a]}</button>`).join("")}</div>`, "full")}
        </div></div>`;

    $$("#form-col .seg button").forEach((b) => b.addEventListener("click", () => {
      set(b.closest(".seg").dataset.field, b.dataset.v);
    }));
    $$("#form-col .addon").forEach((b) => b.addEventListener("click", () => {
      set(b.dataset.addon, cust[b.dataset.addon] === "Yes" ? "No" : "Yes");
    }));
    $("#in-tenure").addEventListener("input", (e) => set("Tenure Months", +e.target.value));
    $("#in-monthly").addEventListener("input", (e) => set("Monthly Charges", +(+e.target.value).toFixed(2)));
    $("#in-total").addEventListener("input", (e) => { cust["Total Charges"] = Math.max(0, +e.target.value || 0); schedule(); });
    $("#in-auto").addEventListener("change", (e) => { autoTotal = e.target.checked; sync(); schedule(); });

    $("#result").innerHTML = `
      <div class="gauge-wrap"><svg viewBox="0 0 260 260"><circle class="gauge-track" cx="130" cy="130" r="110"/><circle class="gauge-val" id="g-arc" cx="130" cy="130" r="110"/></svg>
        <div class="gauge-center"><div><div class="g-num" id="g-num">0<small>%</small></div><div class="g-cap">churn probability</div></div></div></div>
      <div class="verdict"><span class="pill" id="g-pill"></span><p id="g-text"></p></div>
      <div class="res-block"><h4>Risk over the customer's lifetime <small>same customer, different tenure</small></h4><div id="trajectory"></div></div>
      <div class="res-block"><h4>Retention playbook <small>model-estimated effect</small></h4><div id="actions"></div></div>
      <div class="res-block"><h4>Signals in this profile <small>churn rate of similar customers</small></h4><div id="signals"></div></div>`;
    const C = 2 * Math.PI * 110, arc = C * 0.75;
    $$("#result .gauge-track, #g-arc").forEach((c) => c.setAttribute("stroke-dasharray", `${arc} ${C}`));
    $("#g-arc").setAttribute("stroke-dashoffset", arc);
    CS.onResize(placePills);
    loadPreset("new");
  }

  function loadPreset(id) {
    const p = PRESETS.find((x) => x.id === id);
    cust = { ...BASE, ...p.c };
    if (cust["Internet Service"] === "No") CS.ADDONS.forEach((a) => (cust[a] = "No internet service"));
    autoTotal = true;
    $$("#presets .preset").forEach((b) => b.classList.toggle("on", b.dataset.p === id));
    sync();
    schedule();
  }

  function set(f, v) {
    if (f === "Phone Service") cust["Multiple Lines"] = v === "No" ? "No phone service" : cust["Multiple Lines"] === "Yes" ? "Yes" : "No";
    if (f === "Internet Service") CS.ADDONS.forEach((a) => (cust[a] = v === "No" ? "No internet service" : cust[a] === "Yes" ? "Yes" : "No"));
    cust[f] = v;
    $$("#presets .preset").forEach((b) => b.classList.remove("on"));
    sync();
    schedule();
  }

  /** push customer state into the controls */
  function sync() {
    if (autoTotal) cust["Total Charges"] = +(cust["Tenure Months"] * cust["Monthly Charges"]).toFixed(2);
    $$("#form-col .seg").forEach((s) => {
      const f = s.dataset.field;
      const dis = (f === "Multiple Lines" && cust["Phone Service"] === "No");
      s.classList.toggle("disabled", dis);
      s.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === cust[f]));
    });
    const noNet = cust["Internet Service"] === "No";
    $$("#form-col .addon").forEach((b) => { b.disabled = noNet; b.classList.toggle("on", cust[b.dataset.addon] === "Yes"); });
    const t = $("#in-tenure"), m = $("#in-monthly");
    t.value = cust["Tenure Months"]; m.value = cust["Monthly Charges"];
    t.style.setProperty("--p", (cust["Tenure Months"] / 72) * 100 + "%");
    m.style.setProperty("--p", ((cust["Monthly Charges"] - 18) / 102) * 100 + "%");
    $("#v-tenure").textContent = cust["Tenure Months"] + (cust["Tenure Months"] === 1 ? " month" : " months");
    $("#v-monthly").textContent = money(cust["Monthly Charges"], 2);
    const tot = $("#in-total");
    tot.disabled = autoTotal;
    if (autoTotal || document.activeElement !== tot) tot.value = cust["Total Charges"];
    $("#in-auto").checked = autoTotal;
    placePills();
  }

  function placePills() {
    $$("#form-col .seg").forEach((s) => {
      const on = s.querySelector("button.on"), pill = s.querySelector(".seg-pill");
      if (!on || !on.offsetWidth) { pill.style.opacity = on ? pill.style.opacity : 0; return; }
      pill.style.opacity = 1;
      pill.style.width = on.offsetWidth + "px";
      pill.style.height = on.offsetHeight + "px";
      pill.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
    });
  }

  const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); };

  /* ---------- scoring ---------- */
  const withTotal = (c) => ({ ...c, "Total Charges": autoTotal ? +(c["Tenure Months"] * c["Monthly Charges"]).toFixed(2) : c["Total Charges"] });

  function update() {
    const p = CS.predict(cust);
    const lvl = CS.riskLevel(p);
    const C = 2 * Math.PI * 110, arc = C * 0.75;
    const g = $("#g-arc");
    g.style.strokeDashoffset = arc * (1 - p);
    g.style.stroke = CS.riskColor(p);
    CS.countTo($("#g-num"), p * 100, (v) => `${v.toFixed(1)}<small>%</small>`, 700);
    const pill = $("#g-pill");
    pill.className = "pill " + lvl.toLowerCase();
    pill.textContent = lvl + " risk";
    $("#m-num").textContent = pct(p);
    $("#m-bar").style.width = p * 100 + "%";
    $("#m-bar").style.background = CS.riskColor(p);
    $("#m-pill").className = "pill " + lvl.toLowerCase();
    $("#m-pill").textContent = lvl;
    $("#g-text").innerHTML = p >= 0.5
      ? `This customer is <b>likely to churn</b>. Act before the next bill.`
      : p >= 0.3 ? `Not likely to churn yet, but worth watching.` : `This customer is <b>likely to stay</b>.`;

    trajectory();
    actions(p);
    signals();
  }
  function trajectory() {
    const pts = [];
    for (let t = 0; t <= 72; t += 3) pts.push([t, CS.predict(withTotal({ ...cust, "Tenure Months": t }))]);
    const cur = cust["Tenure Months"];
    CS.lineChart($("#trajectory"), {
      label: "Churn probability by tenure", height: 170,
      series: [{ name: "Churn probability", color: "var(--brand)", points: pts, area: "url(#rocGrad)" }],
      xDomain: [0, 72], yDomain: [0, 1], xTicks: [0, 12, 24, 36, 48, 60, 72], yTicks: [0, 0.5, 1],
      xFmt: (v) => v + "m", yFmt: (v) => Math.round(v * 100) + "%",
      marker: { x: cur, y: CS.predict(cust), label: "now" },
      tipFmt: (h) => `<b>At ${h[0][0]} months</b>${pct(h[0][1])} churn probability`,
    });
  }

  function actions(p) {
    const net = cust["Internet Service"] !== "No";
    const cands = [];
    const add = (label, sub, change) => {
      const c = withTotal({ ...cust, ...change });
      const np = CS.predict(c);
      if (p - np > 0.005) cands.push({ label, sub, change, np, d: p - np });
    };
    if (cust.Contract !== "Two year") add(cust.Contract === "One year" ? "Upgrade to a 2-year contract" : "Offer a 2-year contract", "Lock-in with a loyalty price", { Contract: "Two year" });
    if (cust.Contract === "Month-to-month") add("Offer a 1-year contract", "Smaller commitment, still stabilising", { Contract: "One year" });
    if (!/automatic/.test(cust["Payment Method"])) add("Move to automatic card payment", "Removes the monthly “should I pay?” moment", { "Payment Method": "Credit card (automatic)" });
    if (net && cust["Tech Support"] !== "Yes") add("Add free tech support", "Customers with support churn far less", { "Tech Support": "Yes" });
    if (net && cust["Online Security"] !== "Yes") add("Add online security", "Bundled protection builds stickiness", { "Online Security": "Yes" });
    if (net && cust["Online Backup"] !== "Yes") add("Add online backup", "Customer data stored with you", { "Online Backup": "Yes" });
    add("Give a 15% loyalty discount", `New bill ${money(cust["Monthly Charges"] * 0.85, 2)} per month`, { "Monthly Charges": +(cust["Monthly Charges"] * 0.85).toFixed(2) });
    cands.sort((a, b) => b.d - a.d);
    // one action per field (e.g. only the better of the 1-year / 2-year contract offers)
    const used = new Set();
    const top = cands.filter((a) => { const f = Object.keys(a.change)[0]; if (used.has(f)) return false; used.add(f); return true; }).slice(0, 4);
    const box = $("#actions");
    if (!top.length) { box.innerHTML = `<div class="empty-note">No single change lowers the risk noticeably — this customer is already in good shape.</div>`; return; }
    const combo = withTotal(top.slice(0, 3).reduce((c, a) => ({ ...c, ...a.change }), { ...cust }));
    const cp = CS.predict(combo);
    box.innerHTML = top.map((a, i) => `<div class="action" style="--d:${i * 0.06}s"><b>${a.label}</b><span class="delta">−${(a.d * 100).toFixed(1)} pts</span>
        <span class="a-sub">${a.sub} · risk ${pct(p)} → ${pct(a.np)}</span><span class="a-bar"><i style="width:${Math.min(100, (a.d / p) * 100)}%"></i></span></div>`).join("") +
      (top.length > 1 ? `<div class="callout" style="margin-top:12px">Combining the top ${Math.min(3, top.length)} actions brings the risk from <b>${pct(p)}</b> to <b>${pct(cp)}</b> (${CS.riskLevel(cp).toLowerCase()} risk).</div>` : "");
  }

  const overall = CS.churnRate(rows);
  const rateCache = {};
  const rateOf = (f, v) => {
    const k = f + "|" + v;
    if (!(k in rateCache)) { const g = rows.filter((r) => r[f] === v); rateCache[k] = [CS.churnRate(g), g.length]; }
    return rateCache[k];
  };
  function signals() {
    const sig = [];
    const fields = ["Contract", "Internet Service", "Payment Method", "Tech Support", "Online Security", "Paperless Billing", "Senior Citizen", "Partner", "Dependents", "Device Protection", "Online Backup"];
    fields.forEach((f) => {
      if (cust[f] === "No internet service") return; // already covered by "Internet Service: No"
      const [r, n] = rateOf(f, cust[f]);
      sig.push({ label: `${f}: ${cust[f]}`, r, n });
    });
    const tg = CS.tenureGroup(cust["Tenure Months"]);
    const tgRows = rows.filter((r) => r._tg === tg);
    sig.push({ label: `Tenure: ${CS.TENURE_GROUPS[tg]}`, r: CS.churnRate(tgRows), n: tgRows.length });
    sig.sort((a, b) => Math.abs(b.r - overall) - Math.abs(a.r - overall));
    $("#signals").innerHTML = sig.slice(0, 5).map((s) => `<div class="signal" data-tip="<b>${CS.esc(s.label)}</b>${pct(s.r)} of ${int(s.n)} customers with this value churned (average ${pct(overall)})">
      <i class="s-dot" style="background:${s.r > overall ? "var(--churn)" : "var(--stay)"}"></i><span>${CS.esc(s.label)}</span><b>${pct(s.r)}</b>
      <span class="tiny" style="flex:none">${s.r > overall ? "▲ above avg" : "▼ below avg"}</span></div>`).join("");
  }

  function enter() { requestAnimationFrame(() => { placePills(); const t = $("#trajectory"); t._render && t._render(); }); }
})();
