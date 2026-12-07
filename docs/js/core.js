/* ChurnSense core: helpers, dataset, motion and chart primitives. */
(function () {
  "use strict";
  const CS = (window.CS = {});
  const E = window.ChurnEngine;
  const D = window.CHURN_DATA;

  /* ---------------- helpers ---------------- */
  CS.$ = (s, r = document) => r.querySelector(s);
  CS.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  CS.h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  CS.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  CS.pct = (v, d = 1) => (v * 100).toFixed(d) + "%";
  CS.int = (v) => Math.round(v).toLocaleString("en-US");
  CS.money = (v, d = 0) => "$" + Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  CS.moneyK = (v) => (v >= 1e6 ? "$" + (v / 1e6).toFixed(2) + "M" : v >= 1e4 ? "$" + (v / 1e3).toFixed(1) + "K" : CS.money(v));
  CS.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  CS.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  CS.riskLevel = E.riskLevel;
  CS.riskColor = (p) => (p >= 0.6 ? "var(--crit)" : p >= 0.3 ? "var(--warn)" : "var(--good)");

  /* ---------------- dataset ---------------- */
  CS.FIELDS = Object.keys(D.cols);
  CS.CATS = {};
  CS.FIELDS.forEach((f) => { if (D.cols[f].type === "cat") CS.CATS[f] = D.cols[f].cats; });
  CS.ADDONS = ["Online Security", "Online Backup", "Device Protection", "Tech Support", "Streaming TV", "Streaming Movies"];
  CS.TENURE_GROUPS = ["0–12 mo", "13–24 mo", "25–48 mo", "49–72 mo"];
  CS.tenureGroup = (t) => (t <= 12 ? 0 : t <= 24 ? 1 : t <= 48 ? 2 : 3);

  CS.rows = [];
  for (let i = 0; i < D.n; i++) {
    const r = {};
    for (const f of CS.FIELDS) {
      const c = D.cols[f];
      r[f] = c.type === "num" ? c.values[i] : c.cats[+c.codes[i]];
    }
    r._churn = +D.churn[i];
    r._tg = CS.tenureGroup(r["Tenure Months"]);
    r._addons = CS.ADDONS.reduce((s, a) => s + (r[a] === "Yes" ? 1 : 0), 0);
    CS.rows.push(r);
  }
  let probs = null;
  CS.prob = (i) => {
    if (!probs) probs = CS.rows.map((r) => E.predict(r));
    return probs[i];
  };
  CS.predict = E.predict;

  /** churn stats for a list of rows grouped by key function, in the given order */
  CS.rateBy = (rows, keyFn, order) => {
    const m = new Map(order.map((k) => [k, { label: k, n: 0, churned: 0 }]));
    for (const r of rows) {
      const k = keyFn(r);
      if (!m.has(k)) m.set(k, { label: k, n: 0, churned: 0 });
      const g = m.get(k);
      g.n++; g.churned += r._churn;
    }
    return [...m.values()].map((g) => ({ ...g, rate: g.n ? g.churned / g.n : 0 }));
  };
  CS.churnRate = (rows) => (rows.length ? rows.reduce((s, r) => s + r._churn, 0) / rows.length : 0);

  /* ---------------- motion ---------------- */
  const revealIO = new IntersectionObserver((ents) => {
    for (const e of ents) if (e.isIntersecting) { e.target.classList.add("in"); revealIO.unobserve(e.target); }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  CS.observeReveals = (root = document) => CS.$$("[data-reveal]:not(.in), .kpi:not(.in), .draw:not(.in)", root).forEach((el) => revealIO.observe(el));

  /** run fn once when el first becomes visible */
  CS.whenVisible = (el, fn) => {
    if (el._seen) return fn();
    const io = new IntersectionObserver((ents) => {
      if (ents.some((e) => e.isIntersecting)) { io.disconnect(); el._seen = true; fn(); }
    }, { threshold: 0.15 });
    io.observe(el);
  };

  /** tween a number shown in an element */
  CS.countTo = (el, to, fmt = CS.int, dur = 1100) => {
    if (!el) return;
    const from = el._v ?? 0;
    el._v = to;
    if (CS.reduced) { el.innerHTML = fmt(to); return; }
    cancelAnimationFrame(el._raf);
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 4);
      el.innerHTML = fmt(from + (to - from) * e);
      if (k < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  };

  /* tooltip (event delegation on [data-tip]) */
  const tip = document.getElementById("tooltip");
  const placeTip = (x, y) => {
    const w = tip.offsetWidth, hgt = tip.offsetHeight;
    let left = x + 16, top = y - hgt - 12;
    if (left + w > innerWidth - 8) left = x - w - 16;
    if (top < 8) top = y + 18;
    tip.style.left = left + "px"; tip.style.top = top + "px";
  };
  document.addEventListener("pointerover", (e) => {
    const t = e.target.closest("[data-tip]");
    if (!t) return;
    tip.innerHTML = t.dataset.tip;
    tip.classList.add("on");
    placeTip(e.clientX, e.clientY);
  });
  document.addEventListener("pointermove", (e) => { if (tip.classList.contains("on")) placeTip(e.clientX, e.clientY); });
  document.addEventListener("pointerout", (e) => {
    const t = e.target.closest("[data-tip]");
    if (t && !t.contains(e.relatedTarget)) tip.classList.remove("on");
  });
  CS.showTip = (html, x, y) => { tip.innerHTML = html; tip.classList.add("on"); placeTip(x, y); };
  CS.hideTip = () => tip.classList.remove("on");

  /* pointer-follow glow + subtle tilt on cards */
  document.addEventListener("pointermove", (e) => {
    const g = e.target.closest(".glow");
    if (!g) return;
    const r = g.getBoundingClientRect();
    g.style.setProperty("--mx", e.clientX - r.left + "px");
    g.style.setProperty("--my", e.clientY - r.top + "px");
  });

  /* resize registry so SVG charts re-render at the right pixel width */
  const resizers = new Set();
  CS.onResize = (fn) => resizers.add(fn);
  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => resizers.forEach((f) => f()), 160); });

  /* ---------------- chart primitives ---------------- */

  /** KPI tile */
  CS.kpi = (label, id, note = "") =>
    `<div class="kpi" data-reveal><div class="k-label">${label}</div><div class="k-value num" id="${id}">–</div>${note ? `<div class="k-note" id="${id}-note">${note}</div>` : ""}<div class="k-bar"></div></div>`;

  /**
   * Horizontal rate bars. items: [{label, rate, n, churned}]. Updates in place so filters animate.
   * opts: {avg, max, cls, valueFmt, color}
   */
  CS.bars = (el, items, opts = {}) => {
    const max = opts.max ?? Math.max(0.25, ...items.map((d) => d.rate)) * 1.08;
    let box = el.querySelector(".bars");
    if (!box) { box = CS.h(`<div class="bars ${opts.cls || ""}"></div>`); el.appendChild(box); }
    const fmt = opts.valueFmt || ((d) => CS.pct(d.rate));
    const seen = new Set();
    items.forEach((d, i) => {
      let row = box.querySelector(`[data-k="${CSS.escape(d.label)}"]`);
      if (!row) {
        row = CS.h(`<div class="bar-row" data-k="${CS.esc(d.label)}"><span class="b-label"></span><div class="b-track"><div class="b-fill"></div>${opts.avg != null ? '<div class="b-avg"></div>' : ""}</div><span class="b-val"></span></div>`);
        box.appendChild(row);
      }
      box.appendChild(row); // keep order
      seen.add(row);
      row.querySelector(".b-label").textContent = d.label;
      row.querySelector(".b-val").textContent = d.n ? fmt(d) : "–";
      row.dataset.tip = `<b>${CS.esc(d.label)}</b>${d.n ? `${CS.pct(d.rate)} churned<br><span class="muted">${CS.int(d.churned)} of ${CS.int(d.n)} customers</span>` : "No customers in this filter"}`;
      const fill = row.querySelector(".b-fill");
      if (opts.color) fill.style.background = typeof opts.color === "function" ? opts.color(d, i) : opts.color;
      const apply = () => {
        fill.style.width = (d.n ? Math.min(100, (d.rate / max) * 100) : 0) + "%";
        const avg = row.querySelector(".b-avg");
        if (avg) avg.style.left = Math.min(100, (opts.avg / max) * 100) + "%";
      };
      CS.whenVisible(el, () => requestAnimationFrame(apply));
    });
    [...box.children].forEach((c) => { if (!seen.has(c)) c.remove(); });
  };

  /**
   * Line / area chart rendered at the container's pixel width.
   * cfg: {series:[{name,color,points:[[x,y]],area}], xDomain, yDomain, xTicks, yTicks, xFmt, yFmt, height,
   *       xLabel, yLabel, diagonal, marker:{x,y,label}, tipFmt(x, values)}
   */
  CS.lineChart = (el, cfg) => {
    const render = () => {
      const W = Math.max(280, el.clientWidth || 520), H = cfg.height || 260;
      const m = { l: 46, r: 16, t: 14, b: 40 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const [x0, x1] = cfg.xDomain, [y0, y1] = cfg.yDomain;
      const X = (v) => m.l + ((v - x0) / (x1 - x0)) * iw;
      const Y = (v) => m.t + ih - ((v - y0) / (y1 - y0)) * ih;
      const xf = cfg.xFmt || ((v) => v), yf = cfg.yFmt || ((v) => v);
      let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${CS.esc(cfg.label || "chart")}">`;
      for (const t of cfg.yTicks) s += `<line class="gridline" x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${m.l - 8}" y="${Y(t) + 4}" text-anchor="end">${yf(t)}</text>`;
      for (const t of cfg.xTicks) s += `<text x="${X(t)}" y="${H - m.b + 18}" text-anchor="middle">${xf(t)}</text>`;
      if (cfg.xLabel) s += `<text x="${m.l + iw / 2}" y="${H - 4}" text-anchor="middle" style="fill:var(--ink-3)">${cfg.xLabel}</text>`;
      if (cfg.diagonal) s += `<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x1)}" y2="${Y(y1)}" stroke="var(--ink-3)" stroke-dasharray="4 5" stroke-width="1.2"/>`;
      cfg.series.forEach((se) => {
        const d = se.points.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join("");
        if (se.area) s += `<path d="${d}L${X(se.points.at(-1)[0])} ${Y(y0)}L${X(se.points[0][0])} ${Y(y0)}Z" fill="${se.area}" style="opacity:${el._drawn ? 1 : 0};transition:opacity 1.2s var(--ease) .5s" class="area"/>`;
        let len = 0;
        for (let i = 1; i < se.points.length; i++) len += Math.hypot(X(se.points[i][0]) - X(se.points[i - 1][0]), Y(se.points[i][1]) - Y(se.points[i - 1][1]));
        s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" class="draw${el._drawn ? " in" : ""}" style="--len:${Math.ceil(len) + 2}"/>`;
      });
      if (cfg.marker) {
        const mk = cfg.marker;
        s += `<circle cx="${X(mk.x)}" cy="${Y(mk.y)}" r="7" fill="var(--brand)" stroke="var(--card)" stroke-width="3" class="mk"/>`;
        if (mk.label) s += `<text x="${X(mk.x) + 12}" y="${Y(mk.y) - 10}" style="fill:var(--ink);font-weight:700">${mk.label}</text>`;
      }
      s += `<line class="xh" y1="${m.t}" y2="${m.t + ih}" stroke="var(--ink-3)" stroke-width="1" opacity="0"/>`;
      cfg.series.forEach((se, i) => (s += `<circle class="hd hd${i}" r="5" fill="${se.color}" stroke="var(--card)" stroke-width="2" opacity="0"/>`));
      s += `<rect x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent" class="hit"/></svg>`;
      el.innerHTML = s;
      if (cfg.legend !== false && cfg.series.length > 1)
        el.insertAdjacentHTML("beforeend", `<div class="legend">${cfg.series.map((se) => `<span><i style="background:${se.color}"></i>${se.name}</span>`).join("")}</div>`);
      const svg = el.querySelector("svg"), xh = svg.querySelector(".xh"), hit = svg.querySelector(".hit");
      const near = (pts, xv) => pts.reduce((b, p) => (Math.abs(p[0] - xv) < Math.abs(b[0] - xv) ? p : b), pts[0]);
      hit.addEventListener("pointermove", (e) => {
        const r = svg.getBoundingClientRect();
        const xv = x0 + ((e.clientX - r.left - m.l) / iw) * (x1 - x0);
        const hits = cfg.series.map((se) => near(se.points, xv));
        const px = X(hits[0][0]);
        xh.setAttribute("x1", px); xh.setAttribute("x2", px); xh.setAttribute("opacity", 0.6);
        hits.forEach((p, i) => { const c = svg.querySelector(".hd" + i); c.setAttribute("cx", X(p[0])); c.setAttribute("cy", Y(p[1])); c.setAttribute("opacity", 1); });
        CS.showTip(cfg.tipFmt ? cfg.tipFmt(hits) : `<b>${xf(hits[0][0])}</b>${hits.map((p, i) => `${cfg.series[i].name}: ${yf(p[1])}`).join("<br>")}`, e.clientX, e.clientY);
      });
      hit.addEventListener("pointerleave", () => { xh.setAttribute("opacity", 0); svg.querySelectorAll("[class^=hd]").forEach((c) => c.setAttribute("opacity", 0)); CS.hideTip(); });
      CS.whenVisible(el, () => requestAnimationFrame(() => {
        el._drawn = true;
        el.querySelectorAll(".draw").forEach((p) => p.classList.add("in"));
        el.querySelectorAll(".area").forEach((p) => (p.style.opacity = 1));
      }));
    };
    el._render = render;
    if (!el._resizeBound) { el._resizeBound = true; CS.onResize(() => el._render && el._render()); }
    render();
  };

  /** vertical columns. items: [{label, value, color, tip}] */
  CS.columns = (el, items, cfg = {}) => {
    const render = () => {
      const W = Math.max(280, el.clientWidth || 520), H = cfg.height || 230;
      const m = { l: 40, r: 8, t: 22, b: 34 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const max = Math.max(1, ...items.map((d) => d.value)) * 1.1;
      const bw = iw / items.length;
      const Y = (v) => m.t + ih - (v / max) * ih;
      let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${CS.esc(cfg.label || "column chart")}">`;
      [0, 0.5, 1].forEach((k) => { const v = Math.round(max * k / 1.1); s += `<line class="gridline" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`; });
      items.forEach((d, i) => {
        const x = m.l + i * bw + 1, w = Math.max(2, bw - 2), y = Y(d.value), hgt = m.t + ih - y;
        s += `<g data-tip="${CS.esc(d.tip || `<b>${d.label}</b>${d.value}`)}"><rect x="${x}" y="${m.t}" width="${w}" height="${ih}" fill="transparent"/>`;
        s += `<rect class="col" x="${x}" y="${y}" width="${w}" height="${Math.max(0, hgt)}" rx="3" fill="${d.color || "var(--brand)"}" style="transform-origin:${x}px ${m.t + ih}px;transform:scaleY(0);transition:transform .9s var(--ease) ${i * 25}ms"/></g>`;
        if (cfg.labelEvery && i % cfg.labelEvery === 0) s += `<text x="${x + w / 2}" y="${H - m.b + 18}" text-anchor="middle">${d.label}</text>`;
      });
      s += `</svg>`;
      el.innerHTML = s;
      CS.whenVisible(el, () => requestAnimationFrame(() => el.querySelectorAll(".col").forEach((c) => (c.style.transform = "scaleY(1)"))));
    };
    el._render = render;
    if (!el._resizeBound) { el._resizeBound = true; CS.onResize(() => el._render && el._render()); }
    render();
  };

  /** donut. items [{label, value, color}] */
  CS.donut = (el, items, center) => {
    const total = items.reduce((s, d) => s + d.value, 0) || 1;
    const R = 70, C = 2 * Math.PI * R;
    let off = 0, arcs = "";
    items.forEach((d, i) => {
      const len = (d.value / total) * C;
      const gap = d.value && items.filter((x) => x.value).length > 1 ? 3 : 0;
      arcs += `<circle r="${R}" cx="90" cy="90" fill="none" stroke="${d.color}" stroke-width="22" stroke-dasharray="0 ${C}" data-len="${Math.max(0, len - gap)}" data-off="${-off}"
        style="transition:stroke-dasharray 1.2s var(--ease) ${i * 0.12}s" stroke-dashoffset="${-off}" data-tip="<b>${d.label}</b>${CS.int(d.value)} customers · ${CS.pct(d.value / total)}"/>`;
      off += len;
    });
    el.innerHTML = `<div style="display:flex;align-items:center;gap:26px;flex-wrap:wrap;justify-content:center">
      <div style="position:relative;width:180px;height:180px"><svg viewBox="0 0 180 180" style="transform:rotate(-90deg)">${arcs}</svg>
      <div style="position:absolute;inset:0;display:grid;place-items:center;text-align:center"><div><div style="font-size:30px;font-weight:800;letter-spacing:-.04em">${center[0]}</div><div class="tiny">${center[1]}</div></div></div></div>
      <div style="display:grid;gap:10px">${items.map((d) => `<div style="display:flex;align-items:center;gap:10px;font-size:14px"><i style="width:12px;height:12px;border-radius:4px;background:${d.color}"></i><span style="min-width:70px">${d.label}</span><b class="num">${CS.int(d.value)}</b><span class="tiny">${CS.pct(d.value / total, 0)}</span></div>`).join("")}</div></div>`;
    CS.whenVisible(el, () => requestAnimationFrame(() => el.querySelectorAll("circle").forEach((c) => (c.style.strokeDasharray = `${c.dataset.len} ${C}`))));
  };
})();
