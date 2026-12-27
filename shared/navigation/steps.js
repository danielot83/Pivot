/*
 * shared/navigation/steps.js
 *
 * "Step by step": a long form (a match, a session, an assessment, a play) shown one part at a time.
 * A bar with the steps, "Back / Next", and the list and the team picker out of the way while something is open.
 * Only what is seen changes: every field stays in the page with its value, so saving works the same from any step.
 *
 * Who prefers the whole page presses "See everything at once" (the same switch as "Step by step" in Customize,
 * so it is remembered in the account). Then the page is as if this file did not exist.
 *
 * Use, once per page:
 *   const matchSteps = pivotSteps({ area: "#match-area", away: "#list", before: "#save-bar", back: "All matches",
 *     title: () => "…", close: () => …, state: () => […], ignore: "#filters", steps: [{ name: "The match", parts: ["#a", "#b"] }] });
 *   matchSteps.open(id, step)  after everything has been read and drawn;  .saved()  after a good save.
 * A part may be in several steps; what is in none is always seen. A step whose parts were all hidden in Customize is skipped.
 *
 * Contents of this file (search for the title):
 *   1. Drawing the bar
 *   2. Changing step
 *   3. Opening, saving and going back to the list
 *   4. For the help and for warnings: show the step where something is
 */
(function () {
  "use strict";
  const PART = "Step by step", all = [];

  window.pivotSteps = function (opt) {
    // ============================================================================
    // 1. DRAWING THE BAR
    // Top: back to the list, what is open, the steps. Bottom: Back and Next, before the save buttons.
    // ============================================================================
    const area = document.querySelector(opt.area), q = (sel) => [...document.querySelectorAll(sel)];
    const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; if (tag === "button") n.type = "button"; return n; };
    let isOpen = false, ready = false, now = 0, openId, clean = "";
    const on = () => !window.__PIVOT_ALL_AT_ONCE && !pivotIsHidden(pivotThisPage(), PART);   // the first one: tests of the whole page

    const bar = make("div", "pv-steps"), head = make("div", "pv-steps-head"), list = make("div", "pv-steps-list"), foot = make("div", "pv-steps-foot");
    const back = make("button", "pv-steps-link pv-steps-back", "← " + _t(opt.back)), title = make("strong", "pv-steps-title"), whole = make("button", "pv-steps-link pv-steps-all", _t("See everything at once"));
    title.setAttribute("data-i18n-skip", ""); list.setAttribute("role", "group"); list.setAttribute("aria-label", _t("Steps"));
    const tabs = opt.steps.map((s, i) => {
      const b = make("button", "pv-step"); b.append(make("span", "pv-step-n", String(i + 1)), make("span", "pv-step-name", _t(s.name)));
      b.title = _t(s.name); b.addEventListener("click", () => go(i)); list.append(b); return b;
    });
    const prev = make("button", "btn btn-secondary"), next = make("button", "btn btn-secondary pv-steps-next");
    head.append(back, title, whole); bar.append(head, list); foot.append(prev, next);
    const again = make("button", "pv-steps-link pv-steps-again", _t("Go step by step"));
    area.prepend(again, bar); const before = opt.before && document.querySelector(opt.before); before ? before.before(foot) : area.append(foot);

    // ============================================================================
    // 2. CHANGING STEP
    // ============================================================================
    // Steps with something to show: hiding all the parts of a step in Customize removes the step.
    function useful() {
      q(".pv-step-off").forEach((n) => { if (n.pvArea === area) n.classList.remove("pv-step-off"); });
      return opt.steps.map((s, i) => i).filter((i) => q(opt.steps[i].parts.join(",")).some((n) => getComputedStyle(n).display !== "none"));
    }
    function draw() {
      const active = on(), steps = useful();
      area.classList.toggle("pv-by-steps", active);
      if (opt.idle) area.classList.toggle("pv-step-idle", active && !isOpen);
      q(opt.away).forEach((n) => n.classList.toggle("pv-away", active && isOpen));
      document.body.classList.toggle("pv-focus", active && isOpen);
      if (!active) { if (opt.onStep && ready) opt.onStep(-1); return; }
      if (!steps.includes(now)) now = steps.find((i) => i > now) ?? steps[steps.length - 1] ?? 0;
      const seen = new Set(q(opt.steps[now].parts.join(",")));
      opt.steps.forEach((s) => q(s.parts.join(",")).forEach((n) => { n.pvArea = area; n.classList.toggle("pv-step-off", !seen.has(n)); }));
      tabs.forEach((b, i) => { b.hidden = !steps.includes(i); b.classList.toggle("on", i === now); b.toggleAttribute("aria-current", i === now); b.firstChild.textContent = steps.indexOf(i) + 1; });
      list.dataset.now = _t(opt.steps[now].name);   // the name below the numbers, on a phone
      const at = steps.indexOf(now), to = (b, i, text) => { b.hidden = i === undefined; if (i !== undefined) { b.textContent = text(_t(opt.steps[i].name)); b.onclick = () => go(i); } };
      to(prev, steps[at - 1], () => "← " + _t("Back")); to(next, steps[at + 1], (n) => _t("Next: {step}", { step: n }) + " →");
      title.textContent = opt.title && isOpen ? opt.title() : "";
      if (opt.onStep && ready) opt.onStep(now);
    }
    function go(i) { now = i; draw(); if (on()) window.scrollTo(0, 0); }

    // ============================================================================
    // 3. OPENING, SAVING AND GOING BACK TO THE LIST
    // What is written is compared with what was there when it was opened or saved: going back asks only if it changed.
    // ============================================================================
    function written() {
      const fields = [...area.querySelectorAll("input[id], select[id], textarea[id]")].filter((f) => f.type !== "file" && !(opt.ignore && f.closest(opt.ignore)));
      return JSON.stringify([fields.map((f) => [f.id, f.type === "checkbox" ? f.checked : f.value]), opt.state ? opt.state() : 0]);
    }
    const api = {
      // id: what is open. Reading the same thing again (after an import, for example) stays on the same step.
      open(id, step) { const same = isOpen && id === openId; isOpen = true; openId = id; clean = written(); if (same) draw(); else go(step || 0); },
      saved(id) { openId = id; clean = written(); draw(); },
      closed() { if (isOpen) { isOpen = false; draw(); } },
      async leave() {
        if (written() !== clean && !await pivotConfirm(_t("Leave without saving? What you changed since the last save will be lost."))) return;
        opt.close(); api.closed(); window.scrollTo(0, 0);
      },
      on, refresh: draw, step: () => (on() ? now : -1),
      show(el) { const i = opt.steps.findIndex((s) => q(s.parts.join(",")).some((n) => n === el || n.contains(el))); if (i >= 0 && on()) go(i); return i >= 0; },
    };
    back.addEventListener("click", api.leave);
    area.addEventListener("change", () => { if (on() && opt.title) title.textContent = opt.title(); });
    // The page closes the form in many places (another team, delete, cancel): here it is enough to see it gone.
    new MutationObserver(() => { if (isOpen && getComputedStyle(area).display === "none") api.closed(); }).observe(area, { attributes: true, attributeFilter: ["style", "class"] });
    const choose = (steps) => pivotLayoutSet(pivotThisPage(), PART, !steps);
    whole.addEventListener("click", () => choose(false)); again.addEventListener("click", () => choose(true));
    document.addEventListener("pivot-layout", draw);
    all.push(api); draw(); ready = true;   // the first time the page is still loading: onStep waits
    return api;
  };

  // ============================================================================
  // 4. FOR THE HELP AND FOR WARNINGS: SHOW THE STEP WHERE SOMETHING IS
  // ============================================================================
  window.pivotShowPart = (el) => all.some((s) => s.show(el));
})();
