/* Batch: score a CSV file in the browser. */
(function () {
  "use strict";
  const { $, $$, pct, int, money, moneyK, rows } = CS;
  const FIELDS = CS.FIELDS;
  const NUM = ["Tenure Months", "Monthly Charges", "Total Charges"];
  let result = [], extraCols = [], sortKey = "p", sortDir = -1, riskFilter = "All", query = "", shown = 60;

  CS.batch = { init, enter() {} };

  function init() {
    const drop = $("#drop"), file = $("#file");
    ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) readFile(f); });
    file.addEventListener("change", () => { if (file.files[0]) readFile(file.files[0]); file.value = ""; });
    $("#btn-template").addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); download("churn_template.csv", toCSV(FIELDS, rows.slice(0, 3).map((r) => FIELDS.map((f) => r[f])))); });
    $("#btn-sample").addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); sample(); });
    $("#b-search").addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); shown = 60; table(); });
    $("#b-chips").innerHTML = ["All", "High", "Medium", "Low"].map((c) => `<button class="chip${c === "All" ? " on" : ""}" data-c="${c}">${c}</button>`).join("");
    $$("#b-chips .chip").forEach((c) => c.addEventListener("click", () => {
      riskFilter = c.dataset.c; shown = 60;
      $$("#b-chips .chip").forEach((x) => x.classList.toggle("on", x === c));
      table();
    }));
    $("#btn-download").addEventListener("click", () => {
      const head = [...extraCols, ...FIELDS, "Churn Probability", "Risk Level", "Prediction"];
      download("churn_predictions.csv", toCSV(head, result.map((r) => [...extraCols.map((c) => r.extra[c]), ...FIELDS.map((f) => r.c[f]), r.p.toFixed(4), r.level, r.p >= 0.5 ? "Churn" : "Stay"])));
    });
  }

  /* ---------- csv ---------- */
  function parseCSV(text) {
    const out = []; let row = [], cell = "", q = false;
    text = text.replace(/^﻿/, "");
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = "";
        if (row.some((c) => c.trim() !== "")) out.push(row);
        row = [];
      } else cell += ch;
    }
    row.push(cell);
    if (row.some((c) => c.trim() !== "")) out.push(row);
    return out;
  }
  const csvCell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const toCSV = (head, data) => [head, ...data].map((r) => r.map(csvCell).join(",")).join("\n");
  function download(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function readFile(f) {
    if (!/\.csv$/i.test(f.name) && f.type !== "text/csv") return alerts([["err", `“${CS.esc(f.name)}” is not a CSV file.`]]);
    const rd = new FileReader();
    rd.onload = () => score(parseCSV(String(rd.result)), f.name);
    rd.readAsText(f);
  }

  function sample() {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const idx = new Set();
    while (idx.size < 250) idx.add(Math.floor(rnd() * rows.length));
    const head = ["Customer ID", ...FIELDS];
    const data = [...idx].map((i, k) => ["CUST-" + String(k + 1).padStart(4, "0"), ...FIELDS.map((f) => rows[i][f])]);
    score([head, ...data.map((r) => r.map(String))], "sample of 250 customers");
  }

  /* ---------- scoring ---------- */
  function score(table, name) {
    if (table.length < 2) return alerts([["err", "The file has no customer rows."]]);
    const head = table[0].map((c) => c.trim());
    const lower = head.map((c) => c.toLowerCase());
    const missing = FIELDS.filter((f) => !lower.includes(f.toLowerCase()));
    if (missing.length) return alerts([["err", `Missing column${missing.length > 1 ? "s" : ""}: <b>${missing.map(CS.esc).join(", ")}</b>. Download the template to see the expected format.`]]);
    const colIdx = Object.fromEntries(FIELDS.map((f) => [f, lower.indexOf(f.toLowerCase())]));
    extraCols = head.filter((c, i) => !Object.values(colIdx).includes(i) && !/^churn/i.test(c)).slice(0, 2);
    const extraIdx = extraCols.map((c) => head.indexOf(c));
    const bad = [];
    result = [];
    for (let r = 1; r < table.length; r++) {
      const line = table[r], c = {}, problems = [];
      for (const f of FIELDS) {
        const raw = (line[colIdx[f]] ?? "").trim();
        if (NUM.includes(f)) {
          const v = Number(raw);
          if (raw === "" || !isFinite(v) || v < 0) problems.push(f); else c[f] = v;
        } else {
          const hit = CS.CATS[f].find((k) => k.toLowerCase() === raw.toLowerCase());
          if (!hit) problems.push(f); else c[f] = hit;
        }
      }
      if (problems.length) { bad.push([r + 1, problems]); continue; }
      const p = CS.predict(c);
      result.push({ i: r, c, p, level: CS.riskLevel(p), extra: Object.fromEntries(extraCols.map((x, k) => [x, line[extraIdx[k]] ?? ""])) });
    }
    const msgs = [];
    if (bad.length) msgs.push(["warn", `Skipped ${int(bad.length)} row${bad.length > 1 ? "s" : ""} with missing or invalid values — e.g. ${bad.slice(0, 3).map(([n, p]) => `row ${n} (${p.slice(0, 2).join(", ")})`).join("; ")}.`]);
    if (!result.length) msgs.push(["err", "No valid rows to score."]);
    alerts(msgs);
    if (!result.length) return;
    render(name);
  }

  function alerts(list) {
    $("#batch-alerts").innerHTML = list.map(([k, m]) => `<div class="alert ${k}">${m}</div>`).join("");
    if (list.some(([k]) => k === "err")) $("#batch-results").classList.remove("on");
  }

  function render(name) {
    const box = $("#batch-results");
    box.classList.remove("on"); void box.offsetWidth; box.classList.add("on");
    const high = result.filter((r) => r.level === "High"), med = result.filter((r) => r.level === "Medium"), low = result.filter((r) => r.level === "Low");
    $("#batch-kpis").innerHTML =
      CS.kpi("Customers scored", "bk-n", CS.esc(name)) + CS.kpi("High-risk customers", "bk-high", "probability ≥ 60%") +
      CS.kpi("Expected churners", "bk-exp", "sum of all probabilities") + CS.kpi("Monthly revenue at risk", "bk-rev", "billed to high-risk customers");
    $$("#batch-kpis .kpi").forEach((k) => k.classList.add("in"));
    CS.countTo($("#bk-n"), result.length);
    CS.countTo($("#bk-high"), high.length);
    CS.countTo($("#bk-exp"), result.reduce((s, r) => s + r.p, 0));
    CS.countTo($("#bk-rev"), high.reduce((s, r) => s + r.c["Monthly Charges"], 0), moneyK);
    $("#b-mix")._seen = false;
    CS.donut($("#b-mix"), [
      { label: "High", value: high.length, color: "var(--crit)" },
      { label: "Medium", value: med.length, color: "var(--warn)" },
      { label: "Low", value: low.length, color: "var(--good)" },
    ], [pct(high.length / result.length, 0), "high risk"]);
    const bins = Array.from({ length: 10 }, (_, i) => ({ lo: i / 10, n: 0 }));
    result.forEach((r) => bins[Math.min(9, Math.floor(r.p * 10))].n++);
    CS.columns($("#b-hist"), bins.map((b) => ({
      label: Math.round(b.lo * 100) + "%", value: b.n, color: CS.riskColor(b.lo + 0.05),
      tip: `<b>${Math.round(b.lo * 100)}–${Math.round(b.lo * 100 + 10)}% probability</b>${int(b.n)} customers`,
    })), { labelEvery: 1, label: "Probability distribution" });
    sortKey = "p"; sortDir = -1; riskFilter = "All"; query = ""; shown = 60;
    $("#b-search").value = "";
    $$("#b-chips .chip").forEach((x) => x.classList.toggle("on", x.dataset.c === "All"));
    table();
    setTimeout(() => box.scrollIntoView({ behavior: CS.reduced ? "auto" : "smooth", block: "start" }), 120);
  }

  const COLS = () => [
    ...extraCols.map((c) => ({ k: "x:" + c, l: c, v: (r) => r.extra[c] })),
    { k: "level", l: "Risk", v: (r) => r.level, html: (r) => `<span class="pill ${r.level.toLowerCase()}">${r.level}</span>` },
    { k: "p", l: "Churn probability", v: (r) => r.p, html: (r) => `<div class="prob-cell"><span class="num" style="width:46px">${pct(r.p)}</span><span class="mini"><i style="width:${r.p * 100}%;background:${CS.riskColor(r.p)}"></i></span></div>` },
    { k: "Contract", l: "Contract", v: (r) => r.c.Contract },
    { k: "Tenure Months", l: "Tenure", v: (r) => r.c["Tenure Months"], html: (r) => r.c["Tenure Months"] + " mo" },
    { k: "Monthly Charges", l: "Monthly", v: (r) => r.c["Monthly Charges"], html: (r) => money(r.c["Monthly Charges"], 2) },
    { k: "Internet Service", l: "Internet", v: (r) => r.c["Internet Service"] },
    { k: "Payment Method", l: "Payment", v: (r) => r.c["Payment Method"] },
    { k: "Tech Support", l: "Tech support", v: (r) => r.c["Tech Support"] },
  ];

  function table() {
    const cols = COLS();
    let list = result.filter((r) => riskFilter === "All" || r.level === riskFilter);
    if (query) list = list.filter((r) => [...Object.values(r.extra), ...Object.values(r.c), r.level].some((v) => String(v).toLowerCase().includes(query)));
    const col = cols.find((c) => c.k === sortKey) || cols.find((c) => c.k === "p");
    list.sort((a, b) => { const x = col.v(a), y = col.v(b); return (x > y ? 1 : x < y ? -1 : 0) * sortDir; });
    const t = $("#b-table");
    t.innerHTML = `<thead><tr>${cols.map((c) => `<th data-k="${CS.esc(c.k)}">${CS.esc(c.l)}${c.k === sortKey ? (sortDir < 0 ? " ↓" : " ↑") : ""}</th>`).join("")}</tr></thead>
      <tbody>${list.slice(0, shown).map((r) => `<tr>${cols.map((c) => `<td>${c.html ? c.html(r) : CS.esc(c.v(r))}</td>`).join("")}</tr>`).join("") ||
      `<tr><td colspan="${cols.length}" class="muted" style="text-align:center;padding:30px">No customers match.</td></tr>`}</tbody>`;
    if (list.length > shown) t.insertAdjacentHTML("beforeend", `<tfoot><tr><td colspan="${cols.length}" class="more-row"><button class="btn btn-ghost btn-sm" id="b-more">Show more (${int(list.length - shown)} left)</button></td></tr></tfoot>`);
    $$("th", t).forEach((th) => th.addEventListener("click", () => {
      if (sortKey === th.dataset.k) sortDir *= -1; else { sortKey = th.dataset.k; sortDir = th.dataset.k === "p" ? -1 : 1; }
      table();
    }));
    const more = $("#b-more");
    if (more) more.addEventListener("click", () => { shown += 100; table(); });
  }
})();
