/* App shell: router with view transitions, theme, nav indicator, scroll progress. */
(function () {
  "use strict";
  const { $, $$ } = CS;
  const ROUTES = ["home", "insights", "predict", "batch", "model", "about"];
  const VIEWS = { home: CS.home, insights: CS.insights, predict: CS.predictView, batch: CS.batch, model: CS.modelView, about: { init() {}, enter() {} } };
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  const inited = {};
  let current = null;

  /** run a DOM change inside a view transition, ignoring "skipped" rejections when the user clicks quickly */
  const transition = (fn) => {
    if (!document.startViewTransition || CS.reduced) return fn();
    const t = document.startViewTransition(fn);
    [t.ready, t.finished, t.updateCallbackDone].forEach((p) => p && p.catch(() => {}));
  };

  const routeOf = () => { const r = location.hash.replace(/^#\/?/, "").split("?")[0]; return ROUTES.includes(r) ? r : "home"; };

  function movePill() {
    const a = $(`.tab[data-route="${current}"]`), pill = $("#tab-pill");
    if (!a) return;
    pill.style.width = a.offsetWidth + "px";
    pill.style.height = a.offsetHeight + "px";
    pill.style.transform = `translate(${a.offsetLeft}px, ${a.offsetTop}px)`;
  }

  function show(route) {
    const prev = current;
    current = route;
    $$(".tab").forEach((t) => { const on = t.dataset.route === route; t.classList.toggle("active", on); t.toggleAttribute("aria-current", on); });
    movePill();
    if (prev && VIEWS[prev].leave) VIEWS[prev].leave();
    $$(".view").forEach((v) => v.classList.toggle("active", v.dataset.view === route));
    const view = $(`#view-${route}`);
    window.scrollTo(0, 0);
    if (!inited[route]) { VIEWS[route].init(); inited[route] = true; }
    if (!document.startViewTransition || CS.reduced) { view.classList.remove("enter"); void view.offsetWidth; view.classList.add("enter"); }
    VIEWS[route].enter();
    CS.observeReveals(view);
    document.title = (route === "home" ? "" : $(`.tab[data-route="${route}"]`).textContent.trim() + " · ") + "ChurnSense — Customer Churn Prediction";
    onScroll();
  }

  function navigate() {
    const route = routeOf();
    if (route === current) return;
    // read the hash again when the transition runs, so fast clicks always end on the latest page
    if (current) transition(() => { const r = routeOf(); if (r !== current) show(r); });
    else show(route);
  }
  addEventListener("hashchange", navigate);

  /* theme */
  $("#theme-btn").addEventListener("click", () => {
    const go = () => {
      const light = document.documentElement.dataset.theme !== "light";
      document.documentElement.dataset.theme = light ? "light" : "dark";
      document.querySelector('meta[name="theme-color"]').content = light ? "#f5f5f7" : "#060608";
      try { localStorage.setItem("cs-theme", light ? "light" : "dark"); } catch (e) {}
    };
    transition(go);
  });

  /* scroll progress + hide nav on scroll down */
  let lastY = 0;
  function onScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    $("#progress").style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    const nav = $("#nav");
    if (scrollY > 240 && scrollY > lastY + 4) nav.classList.add("hide");
    else if (scrollY < lastY - 4 || scrollY < 240) nav.classList.remove("hide");
    lastY = scrollY;
  }
  addEventListener("scroll", () => requestAnimationFrame(onScroll), { passive: true });
  addEventListener("resize", movePill);
  document.fonts && document.fonts.ready.then(movePill);

  show(routeOf());
})();
