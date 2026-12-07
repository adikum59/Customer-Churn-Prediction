/* Home: hero particles, scroll-scrubbed statement, sticky scrollytelling, pinned horizontal scroller. */
(function () {
  "use strict";
  const { $, $$, h, pct, int, moneyK, rows } = CS;
  const M = window.CHURN_MODEL.metrics;

  const n = rows.length;
  const churned = rows.filter((r) => r._churn);
  const rate = churned.length / n;
  const lostRevenue = churned.reduce((s, r) => s + r["Monthly Charges"], 0);
  const byContract = CS.rateBy(rows, (r) => r.Contract, ["Month-to-month", "One year", "Two year"]);
  const byTenure = CS.rateBy(rows, (r) => CS.TENURE_GROUPS[r._tg], CS.TENURE_GROUPS);
  const fiber = CS.rateBy(rows, (r) => (r["Internet Service"] === "No" ? "No internet" : r["Internet Service"]), ["Fiber optic", "DSL", "No internet"]);
  const echeck = CS.rateBy(rows, (r) => r["Payment Method"], CS.CATS["Payment Method"]).find((d) => d.label === "Electronic check");
  const support = CS.rateBy(rows.filter((r) => r["Internet Service"] !== "No"), (r) => r["Tech Support"], ["No", "Yes"]);
  const security = CS.rateBy(rows.filter((r) => r["Internet Service"] !== "No"), (r) => r["Online Security"], ["No", "Yes"]);

  CS.home = { init, enter, leave };
  let active = false;

  function init() {
    /* KPI strip */
    $("#home-kpis").innerHTML =
      CS.kpi("Customers analysed", "hk-n", "IBM Telco dataset") +
      CS.kpi("Churn rate", "hk-rate", `${int(churned.length)} customers left`) +
      CS.kpi("Monthly revenue lost", "hk-rev", "from customers who churned") +
      CS.kpi("Model ROC-AUC", "hk-auc", "on 1,407 unseen customers");
    $$("#home-kpis .kpi").forEach((k, i) => k.style.setProperty("--d", i * 0.08 + "s"));
    const kpiBox = $("#home-kpis");
    CS.whenVisible(kpiBox, () => {
      CS.countTo($("#hk-n"), n);
      CS.countTo($("#hk-rate"), rate * 100, (v) => v.toFixed(1) + "%");
      CS.countTo($("#hk-rev"), lostRevenue, moneyK);
      CS.countTo($("#hk-auc"), M.roc_auc, (v) => v.toFixed(3));
    });

    /* statement — words light up as you scroll */
    const words = `Roughly 1 in 4 customers walked away — taking ${moneyK(lostRevenue)} in monthly revenue with them. Most of them could have been kept.`.split(" ");
    $("#statement").innerHTML = words.map((w) => `<span class="w${/^(1|4|walked|away|\$.*)$/.test(w) ? " hl" : ""}">${w}</span>`).join(" ");

    buildStory();
    buildHScroll();
    initCanvas();
  }

  /* ---------------- scrollytelling ---------------- */
  function buildStory() {
    const fb = fiber.find((d) => d.label === "Fiber optic");
    const steps = [
      { k: "The baseline", t: `${pct(rate)} of customers left.`, p: `Out of ${int(n)} customers, ${int(churned.length)} cancelled their service. That is roughly 27 out of every 100.` },
      { k: "Contracts", t: "Month-to-month is where churn lives.", p: `${pct(byContract[0].rate)} of month-to-month customers left, against only ${pct(byContract[2].rate)} on two-year contracts.` },
      { k: "Tenure", t: "The first year decides everything.", p: `${pct(byTenure[0].rate)} of customers in their first 12 months churned. After four years it drops to ${pct(byTenure[3].rate)}.` },
      { k: "Billing & service", t: "Fiber users and e-check payers leave most.", p: `Fiber optic customers churn at ${pct(fb.rate)}; customers paying by electronic check at ${pct(echeck.rate)}.` },
      { k: "Protection", t: "Support keeps customers.", p: `Internet customers without tech support churn at ${pct(support[0].rate)}, compared with ${pct(support[1].rate)} for those who have it.` },
      { k: "The opportunity", t: "The model finds who's next.", p: "Scored by the model, these are customers who are still active today but look like the ones who left." },
    ];
    $("#story-steps").innerHTML = steps.map((s, i) => `<div class="step" data-i="${i}"><div class="step-inner"><div class="step-k">0${i + 1} · ${s.k}</div><h3>${s.t}</h3><p>${s.p}</p></div></div>`).join("");

    const stage = $("#story-stage");
    const people = Array.from({ length: 100 }, (_, i) => `<span class="person${i < Math.round(rate * 100) ? " gone" : ""}" style="--i:${(i * 37) % 100}"></span>`);
    // scatter the churned dots through the grid
    const order = Array.from({ length: 100 }, (_, i) => i).sort((a, b) => ((a * 61) % 100) - ((b * 61) % 100));
    const grid = order.map((i) => people[i]).join("");

    stage.innerHTML = `
      <div class="scene" data-i="0"><div class="scene-title">100 typical customers</div><div class="people">${grid}</div>
        <div class="legend"><span><i style="background:var(--stay)"></i>Stayed</span><span><i style="background:var(--churn)"></i>Churned</span></div></div>
      <div class="scene" data-i="1"><div class="scene-title">Churn rate by contract</div><div id="sc-contract"></div></div>
      <div class="scene" data-i="2"><div class="scene-title">Churn rate by tenure</div><div id="sc-tenure"></div></div>
      <div class="scene" data-i="3"><div class="scene-title">Highest-risk groups</div>
        <div class="grid g2" style="gap:26px">
          <div><div class="big-num warm-text">${pct(fb.rate, 0)}</div><p class="muted" style="margin:8px 0 0">of fiber optic customers churned</p></div>
          <div><div class="big-num warm-text">${pct(echeck.rate, 0)}</div><p class="muted" style="margin:8px 0 0">of electronic-check payers churned</p></div>
        </div><div id="sc-internet" style="margin-top:30px"></div></div>
      <div class="scene" data-i="4"><div class="scene-title">Churn rate among internet customers</div><div id="sc-support"></div></div>
      <div class="scene" data-i="5"><div class="scene-title">Active customers flagged by the model</div>
        <div class="big-num grad-text" id="sc-risk">–</div><p class="muted" style="margin:10px 0 0;font-size:17px" id="sc-risk-sub"></p>
        <div id="sc-risk-bars" style="margin-top:28px"></div></div>`;

    CS.bars($("#sc-contract"), byContract, { cls: "big", max: 0.5 });
    CS.bars($("#sc-tenure"), byTenure, { cls: "big", max: 0.5 });
    CS.bars($("#sc-internet"), fiber, { cls: "tall", max: 0.5 });
    CS.bars($("#sc-support"), [
      { ...support[0], label: "No tech support" }, { ...support[1], label: "Tech support" },
      { ...security[0], label: "No online security" }, { ...security[1], label: "Online security" },
    ], { cls: "big", max: 0.5, color: (d) => (d.label.startsWith("No") ? "var(--churn)" : "var(--stay)") });

    const stepsEls = $$(".step");
    let current = -1;
    const setStep = (i) => {
      if (i === current) return;
      current = i;
      stepsEls.forEach((s) => s.classList.toggle("active", +s.dataset.i === i));
      $$(".scene", stage).forEach((s) => s.classList.toggle("active", +s.dataset.i === i));
      if (i === 5) riskScene();
    };
    const io = new IntersectionObserver((ents) => {
      ents.forEach((e) => { if (e.isIntersecting) setStep(+e.target.dataset.i); });
    }, { rootMargin: "-45% 0px -45% 0px" });
    stepsEls.forEach((s) => io.observe(s));
    setStep(0);
  }

  let riskDone = false;
  function riskScene() {
    if (riskDone) return;
    riskDone = true;
    const t0 = performance.now();
    const alive = rows.map((r, i) => [r, CS.prob(i)]).filter(([r]) => !r._churn);
    const ms = performance.now() - t0;
    const high = alive.filter(([, p]) => p >= 0.6), med = alive.filter(([, p]) => p >= 0.3 && p < 0.6);
    const rev = high.reduce((s, [r]) => s + r["Monthly Charges"], 0);
    CS.countTo($("#sc-risk"), high.length, int, 1400);
    $("#sc-risk-sub").textContent = `active customers have a churn probability above 60% — ${moneyK(rev)} in monthly revenue at stake. (All ${int(rows.length)} customers scored in ${ms.toFixed(0)} ms, right here in your browser.)`;
    CS.bars($("#sc-risk-bars"), [
      { label: "High risk", rate: high.length / alive.length, n: alive.length, churned: high.length },
      { label: "Medium risk", rate: med.length / alive.length, n: alive.length, churned: med.length },
    ], { cls: "tall", max: 0.3, valueFmt: (d) => int(d.churned), color: (d) => (d.label.startsWith("High") ? "var(--crit)" : "var(--warn)") });
    $$("#sc-risk-bars .bar-row").forEach((r) => (r.dataset.tip = `<b>${r.dataset.k}</b>${r.querySelector(".b-val").textContent} of ${int(alive.length)} active customers`));
  }

  /* ---------------- horizontal pinned scroller ---------------- */
  const ICON = {
    data: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>',
    clean: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
    enc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
    tree: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="4" r="2"/><circle cx="6" cy="13" r="2"/><circle cx="18" cy="13" r="2"/><circle cx="3" cy="21" r="1.5"/><circle cx="9" cy="21" r="1.5"/><path d="M11 6l-4 5M13 6l4 5M5.3 15L3.6 19.6M6.7 15l1.7 4.6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-5-8"/><path d="M8 12l3 3 9-9"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
  };
  function buildHScroll() {
    const cards = [
      ["01 · COLLECT", ICON.data, "Customer records", "Demographics, services, contract and billing for every customer.", int(n)],
      ["02 · CLEAN", ICON.clean, "Data cleaning", "11 rows with blank Total Charges removed, types fixed, target encoded as 0 / 1.", "0 gaps"],
      ["03 · ENCODE", ICON.enc, "Feature engineering", "16 categorical fields one-hot encoded and all features standard-scaled.", "30 features"],
      ["04 · LEARN", ICON.tree, "Gradient Boosting", "100 shallow decision trees, each one correcting the errors of the last.", "100 trees"],
      ["05 · VALIDATE", ICON.check, "Tested on unseen data", `Accuracy ${pct(M.accuracy)} and ROC-AUC ${M.roc_auc.toFixed(3)} on a 20% hold-out set.`, M.roc_auc.toFixed(3)],
      ["06 · ACT", ICON.bolt, "Retention plan", "Each customer gets a risk level, the reasons behind it and the actions most likely to keep them.", "Instant"],
    ];
    $("#hscroll-track").innerHTML = cards.map((c, i) => `<div class="hcard${i === 5 ? " accent" : ""}"><span class="h-step">${c[0]}</span><div class="h-icon">${c[1]}</div><h4>${c[2]}</h4><p>${c[3]}</p><div class="h-stat">${c[4]}</div></div>`).join("") + '<div style="flex:0 0 6vw"></div>';
  }

  /* ---------------- scroll-driven effects ---------------- */
  function onScroll() {
    if (!active) return;
    const vh = innerHeight, sy = scrollY;
    // hero: shrink, fade and lift as you scroll away
    const k = CS.clamp(sy / (vh * 0.9), 0, 1);
    const inner = $("#hero-inner");
    inner.style.transform = `translateY(${k * -60}px) scale(${1 - k * 0.12})`;
    inner.style.opacity = 1 - k * 1.1;
    inner.style.filter = `blur(${k * 6}px)`;

    // statement words
    const st = $("#statement");
    const r = st.getBoundingClientRect();
    const prog = CS.clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35), 0, 1);
    const ws = st.children;
    const lit = Math.round(prog * ws.length);
    for (let i = 0; i < ws.length; i++) ws[i].classList.toggle("lit", i < lit);

    // horizontal pinned track
    const hs = $("#hscroll"), track = $("#hscroll-track");
    const travel = Math.max(0, track.scrollWidth - innerWidth);
    hs.style.height = vh + travel + "px";
    const hr = hs.getBoundingClientRect();
    const hp = CS.clamp(-hr.top / Math.max(1, travel), 0, 1);
    track.style.transform = `translate3d(${-hp * travel}px,0,0)`;
  }
  let ticking = false;
  const scrollHandler = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; onScroll(); });
  };
  addEventListener("scroll", scrollHandler, { passive: true });
  addEventListener("resize", scrollHandler);

  /* ---------------- hero particle field ---------------- */
  let canvasRun = false, ctx, cv, parts = [], mouse = { x: -9999, y: -9999 }, W = 0, H = 0, dpr = 1;
  function initCanvas() {
    cv = $("#hero-canvas");
    ctx = cv.getContext("2d");
    const resize = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(CS.clamp((W * H) / 2600, 160, 620));
      parts = Array.from({ length: count }, (_, i) => spawn(i < count * rate, true));
    };
    addEventListener("resize", () => { if (active) resize(); });
    $("#hero").addEventListener("pointermove", (e) => { const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    $("#hero").addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });
    cv._resize = resize;
  }
  function spawn(churn, initial) {
    const a = Math.random() * Math.PI * 2;
    const rad = (initial ? Math.sqrt(Math.random()) : 0.15 + Math.random() * 0.2) * Math.min(W, H) * 0.62 + 20;
    return { a, rad, base: rad, sp: (0.0006 + Math.random() * 0.0012) * (Math.random() < 0.5 ? 1 : -1), size: 0.8 + Math.random() * 1.8,
      churn, life: initial ? Math.random() : 0, ox: 0, oy: 0 };
  }
  function frame() {
    if (!canvasRun) return;
    const light = document.documentElement.dataset.theme === "light";
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.a += p.sp;
      if (p.churn) { p.life += 0.0016; p.rad = p.base + p.life * p.life * Math.max(W, H) * 0.7; }
      let x = cx + Math.cos(p.a) * p.rad * 1.35, y = cy + Math.sin(p.a) * p.rad * 0.78;
      const dx = x - mouse.x, dy = y - mouse.y, d2 = dx * dx + dy * dy;
      if (d2 < 16000) { const f = (1 - d2 / 16000) * 26; const d = Math.sqrt(d2) || 1; p.ox += (dx / d) * f * 0.08; p.oy += (dy / d) * f * 0.08; }
      p.ox *= 0.94; p.oy *= 0.94;
      x += p.ox; y += p.oy;
      let alpha = p.churn ? Math.max(0, 0.9 - p.life * 0.9) : 0.55;
      if (p.churn && (p.life > 1 || x < -20 || x > W + 20 || y < -20 || y > H + 20)) { parts[i] = spawn(true, false); continue; }
      ctx.beginPath();
      ctx.arc(x, y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.churn ? `rgba(235,98,99,${alpha})` : light ? `rgba(37,125,224,${alpha * 0.7})` : `rgba(140,170,255,${alpha})`;
      ctx.fill();
    }
    requestAnimationFrame(frame);
  }
  const heroIO = new IntersectionObserver((ents) => {
    const vis = ents[0].isIntersecting && active && !CS.reduced;
    if (vis && !canvasRun) { canvasRun = true; requestAnimationFrame(frame); } else if (!vis) canvasRun = false;
  });

  function enter() {
    active = true;
    requestAnimationFrame(() => { cv._resize(); heroIO.observe($("#hero")); onScroll(); });
  }
  function leave() { active = false; canvasRun = false; heroIO.unobserve($("#hero")); }
})();
