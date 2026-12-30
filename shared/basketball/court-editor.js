/*
 * shared/basketball/court-editor.js
 *
 * Drawing on a court with the mouse or the finger. The same for the Exercise creator and Play design.
 * Needs court-diagram.js and court-editor.css.
 *
 * Contents of this file:
 *   1. What the page gives, and what it gets back
 *   2. Finding what is under the pointer
 *   3. Undo, delete and numbers
 *   4. Pointer: place, draw and move
 *   5. The little card of an element
 *   6. Rings and handles, and the size on screen
 */

// ============================================================================
// 1. WHAT THE PAGE GIVES, AND WHAT IT GETS BACK
//   canvas      the canvas of the court
//   court()     kind of court on screen
//   points()    list with the players, balls, texts… · lines() list with the lines and areas. They can be the same list.
//   tool()      tool in use · color() colour in use
//   render()    paints the court; it must call editor.paint(ctx) at the end
//   changed()   called after each change (optional)
//   connect     true: each line remembers who moves with it (pointId), and a ball who has it (carriedBy)
//   locked()    true while nothing can be touched, as during an animation (optional)
// Gives: selected(), select(el), remove(), undo(), clear(), paint(ctx), context(), and close().
// ============================================================================
function pivotCourtEditor(o) {
  const canvas = o.canvas, PEOPLE = ["player", "defender", "coach"], NUMBERED = ["player", "defender"];
  const MOVES = ["arrow", "dribble", "pass", "shot", "screen"], TEXT_MAX = 80, NEAR = 0.06;
  const NAMES = { player: "Attacker", defender: "Defender", coach: "Coach (C)", ball: "Ball", cone: "Cone", post: "Post", handoff: "Handoff (#)", text: "Free text", zone: "Highlighted zone",
    arrow: "Movement (no ball)", dribble: "Movement (dribble)", pass: "Pass (dashed)", screen: "Screen", shot: "Shot/finish (double line)", fake_move: "Fake move", fake_pass: "Fake pass", fake_shot: "Fake shot" };
  let hover = null, chosen = null, drag = null, draft = null, card = null, cardFor = null, timer = null, history = [], quiet = null;

  const size = () => CANVAS_SIZES[o.court()] || CANVAS_SIZES.half;
  const px = (x, y) => courtToPx(o.court(), ...size())(x, y);
  const frac = (x, y) => courtFromPx(o.court(), ...size())(x, y);
  const all = () => (o.points() === o.lines() ? o.points() : o.points().concat(o.lines()));
  const isPoint = (el) => POINT_KINDS.includes(el.type);
  const ends = (el) => [el.points[0], el.points[el.points.length - 1]];
  const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const locked = () => !!(o.locked && o.locked());
  /** Where the pointer is, in pixels of the picture. */
  const place = (e) => { const r = canvas.getBoundingClientRect(), [w, h] = size(); return [(e.clientX - r.left) * w / r.width, (e.clientY - r.top) * h / r.height]; };
  const done = () => { o.render(); if (o.changed) o.changed(); };

  // ============================================================================
  // 2. FINDING WHAT IS UNDER THE POINTER
  // The nearest person or object first, then texts and lines, and the areas last, because they are behind.
  // ============================================================================
  function find(X, Y, touch) {
    const more = touch ? 8 : 0;
    let best = null, near = 15 + more;
    o.points().filter(isPoint).forEach((el) => {
      if (el.type === "text") return;
      const [x, y] = px(el.x, el.y), d = Math.hypot(x - X, y - Y);
      if (d < near) { best = el; near = d; }
    });
    if (best) return { el: best, part: "all" };
    const text = o.points().find((el) => { if (el.type !== "text") return false; const [x, y] = px(el.x, el.y), b = diagramTextBox(el); return Math.abs(X - x) <= b.w / 2 + 4 && Math.abs(Y - y) <= b.h / 2 + 4; });
    if (text) return { el: text, part: "all" };
    near = 7 + more; let part = "all";
    o.lines().forEach((el) => {
      if (!el.points || el.points.length < 2) return;
      const [a, z] = ends(el).map((p) => px(...p)), dx = z[0] - a[0], dy = z[1] - a[1], len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((X - a[0]) * dx + (Y - a[1]) * dy) / len2)), d = Math.hypot(X - a[0] - t * dx, Y - a[1] - t * dy);
      if (d >= near) return;
      best = el; near = d;
      part = Math.hypot(X - z[0], Y - z[1]) < 11 + more ? "end" : Math.hypot(X - a[0], Y - a[1]) < 11 + more ? "start" : "all";
    });
    if (best) return { el: best, part };
    const zone = o.lines().find((el) => { if (el.type !== "zone") return false; const [x, y] = px(el.x, el.y), [x2, y2] = px(el.x + el.w, el.y + el.h); return X >= x - 5 && X <= x2 + 5 && Y >= y - 5 && Y <= y2 + 5; });
    if (!zone) return null;
    const [cx, cy] = px(zone.x + zone.w, zone.y + zone.h);
    return { el: zone, part: Math.hypot(X - cx, Y - cy) < 12 + more ? "corner" : "all" };
  }
  /** The ball that a player has: the one that says so, or one very close. */
  const ballOf = (p) => (NUMBERED.includes(p.type) ? o.points().find((b) => b.type === "ball" && ((p.id && b.carriedBy === p.id) || apart(b, p) < NEAR)) : null);
  /** Who starts a line here: the nearest person or object. A pass or a shot moves the ball, never who has it. */
  function starter(x, y, kind) {
    let best = null, near = 27;
    o.points().forEach((el) => { if (el.type === "text") return; const [a, b] = px(el.x, el.y), [c, d] = px(x, y), r = Math.hypot(a - c, b - d); if (r < near) { best = el; near = r; } });
    if (best && (kind === "pass" || kind === "shot")) best = ballOf(best) || best;
    return best;
  }
  /** With the tool of an object, a click on another of the same family takes it instead of putting a new one on top. */
  const family = (kind) => (PEOPLE.includes(kind) ? "people" : kind);
  const takes = (hit, tool) => tool === "select" || (POINT_KINDS.includes(tool) && isPoint(hit.el) && family(hit.el.type) === family(tool));

  // ============================================================================
  // 3. UNDO, DELETE AND NUMBERS
  // Before each change the two lists are kept, so that "Undo" also brings back what was moved or deleted.
  // ============================================================================
  function remember() {
    const points = o.points(), lines = o.lines();
    history.push({ points, lines, was: JSON.stringify([points, lines]) });
    if (history.length > 60) history.shift();
  }
  function undo() {
    close(); chosen = hover = null;
    const points = o.points(), lines = o.lines();
    let i = history.length - 1; while (i >= 0 && !(history[i].points === points && history[i].lines === lines)) i--;
    if (i < 0) (lines.length ? lines : points).pop();   // drawn before opening: takes away the last one
    else { const [p, l] = JSON.parse(history[i].was); history.splice(i); points.splice(0, points.length, ...p); if (lines !== points) lines.splice(0, lines.length, ...l); }
    done();
  }
  function remove(el) {
    el = el || selected(); if (!el) return false;
    remember(); close();
    [o.points(), o.lines()].forEach((list) => { const i = list.indexOf(el); if (i !== -1) list.splice(i, 1); });
    chosen = hover = drag = null; done();
    return true;
  }
  function clear() { remember(); close(); chosen = hover = null; o.points().length = 0; o.lines().length = 0; done(); }
  function selected() { if (chosen && !all().includes(chosen)) chosen = null; return chosen; }
  /** 1, 2, 3…: the first number that nobody of that side has on this court. */
  function nextNumber(kind) {
    const used = new Set(o.points().filter((p) => p.type === kind).map((p) => String(p.label !== undefined && p.label !== null ? p.label : p.num)));
    let n = 1; while (used.has(String(n))) n++;
    return String(n);
  }

  // ============================================================================
  // 4. POINTER: PLACE, DRAW AND MOVE
  // Moving a player also moves the ball it has and the lines that start or end there. A click without moving opens the card.
  // ============================================================================
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button || locked() || drag || draft) return;
    e.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* very old browsers */ }
    const [X, Y] = place(e), at = frac(X, Y), tool = o.tool(), hit = find(X, Y, e.pointerType === "touch");
    close();
    if (hit && takes(hit, tool)) { chosen = hit.el; startMoving(hit, X, Y); o.render(); return; }
    if (tool === "select") { chosen = null; o.render(); return; }
    if (tool === "text") { writeText(at); return; }
    if (POINT_KINDS.includes(tool)) { add(tool, at); return; }
    const from = tool === "zone" ? null : starter(at.x, at.y, tool);
    draft = { X, Y, hit, from, x: from ? from.x : at.x, y: from ? from.y : at.y };
  });
  function add(kind, at) {
    remember();
    const el = { type: kind, x: at.x, y: at.y, color: o.color() };
    if (o.connect) el.id = "p" + Date.now() + Math.floor(Math.random() * 1000);
    if (NUMBERED.includes(kind)) el.label = nextNumber(kind);
    if (o.connect && kind === "ball") { const who = o.points().find((p) => NUMBERED.includes(p.type) && apart(p, el) < NEAR); if (who) el.carriedBy = who.id; }
    o.points().push(el);
    chosen = null; hover = quiet = el; done();   // no card until the pointer leaves it: the next click may be right there
  }
  async function writeText(at) {
    const t = await pivotPrompt(_t("Text to write on the diagram:"), ""), text = String(t || "").replace(/\s+/g, " ").trim().slice(0, TEXT_MAX);
    if (!text) return;
    remember(); o.points().push({ type: "text", x: at.x, y: at.y, text, color: o.color() }); done();
  }
  function startMoving(hit, X, Y) {
    const el = hit.el, near = (p) => { const [a, b] = px(...p), [c, d] = px(el.x, el.y); return Math.hypot(a - c, b - d) < 12; };
    drag = { el, part: hit.part, X, Y, moved: false, from: JSON.parse(JSON.stringify(el)), with: [] };
    if (!isPoint(el)) return;
    const ball = ballOf(el); if (ball) drag.with.push({ el: ball, x: ball.x, y: ball.y });
    if (el.type === "text") return;
    o.lines().forEach((l) => {
      if (!l.points || l.points.length < 2) return;
      const last = l.points.length - 1;
      if (l.pointId ? l.pointId === el.id || (ball && l.pointId === ball.id) : near(l.points[0])) drag.with.push({ el: l, i: 0, x: l.points[0][0], y: l.points[0][1] });
      if (near(l.points[last])) drag.with.push({ el: l, i: last, x: l.points[last][0], y: l.points[last][1] });
    });
  }
  canvas.addEventListener("pointermove", (e) => {
    if (locked()) return;
    const [X, Y] = place(e), at = frac(X, Y);
    if (drag) { move(X, Y, at); return; }
    if (draft) {
      o.render(); const ctx = context(), tool = o.tool(), el = shape(tool, at);
      if (Math.hypot(X - draft.X, Y - draft.Y) > 3) drawDiagramElement(ctx, px, canvas, el, 1);
      return;
    }
    if (e.pointerType === "touch") return;
    const hit = find(X, Y), el = hit ? hit.el : null, tool = o.tool();
    canvas.style.cursor = !hit ? (tool === "select" ? "default" : "crosshair") : !takes(hit, tool) ? "crosshair" : hit.part === "corner" ? "nwse-resize" : hit.part === "all" ? "grab" : "move";
    if (el === hover) return;
    hover = el; if (quiet && el !== quiet) quiet = null;
    o.render(); clearTimeout(timer);
    if (card && card.classList.contains("open")) return;   // being edited: it does not change by passing over others
    if (!el) { closeSoon(); return; }
    if (el !== quiet) timer = setTimeout(() => { if (hover === el && !drag && !draft) show(el, false); }, 280);
  });
  canvas.addEventListener("pointerleave", () => { if (drag || draft) return; clearTimeout(timer); quiet = null; if (hover) { hover = null; o.render(); } if (card && !card.classList.contains("open")) closeSoon(); });
  function move(X, Y, at) {
    const { el, part, from } = drag;
    if (!drag.moved) { if (Math.hypot(X - drag.X, Y - drag.Y) < 4) return; remember(); drag.moved = true; canvas.style.cursor = "grabbing"; }
    const [ox, oy] = px(0, 0), [ux, uy] = px(1, 1), dx = (X - drag.X) / (ux - ox), dy = (Y - drag.Y) / (uy - oy);
    if (isPoint(el)) {
      const [sx, sy] = px(from.x, from.y), to = frac(sx + X - drag.X, sy + Y - drag.Y);
      el.x = to.x; el.y = to.y;
      drag.with.forEach((w) => { const x = w.x + to.x - from.x, y = w.y + to.y - from.y; if (w.i === undefined) { w.el.x = x; w.el.y = y; } else w.el.points[w.i] = [x, y]; });
    } else if (el.type === "zone") {
      if (part === "corner") { el.w = Math.max(0.03, at.x - el.x); el.h = Math.max(0.03, at.y - el.y); }
      else { el.x = from.x + dx; el.y = from.y + dy; }
    } else {
      const last = el.points.length - 1;
      if (part !== "end") el.points[0] = part === "start" ? [at.x, at.y] : [from.points[0][0] + dx, from.points[0][1] + dy];
      if (part !== "start") el.points[last] = part === "end" ? [at.x, at.y] : [from.points[last][0] + dx, from.points[last][1] + dy];
    }
    o.render();
  }
  function shape(tool, at) {
    if (tool === "zone") return { type: "zone", x: Math.min(draft.x, at.x), y: Math.min(draft.y, at.y), w: Math.abs(at.x - draft.x), h: Math.abs(at.y - draft.y), color: o.color() };
    const el = { type: tool, points: [[draft.x, draft.y], [at.x, at.y]], color: o.color() };
    if (o.connect && draft.from) el.pointId = draft.from.id;
    return el;
  }
  function release(e, cancelled) {
    if (drag) {
      const d = drag; drag = null;
      if (cancelled && !d.moved) return;
      if (!d.moved) { o.render(); show(d.el, true); return; }
      if (o.connect && d.el.points && d.part !== "end") {   // the line may start on somebody else now
        const who = MOVES.includes(d.el.type) || d.el.pointId ? starter(...d.el.points[0], d.el.type) : null;
        if (who) { d.el.pointId = who.id; d.el.points[0] = [who.x, who.y]; } else delete d.el.pointId;
      }
      if (o.connect && d.el.type === "ball") { const who = o.points().find((p) => NUMBERED.includes(p.type) && apart(p, d.el) < NEAR); d.el.carriedBy = who ? who.id : undefined; }
      done(); return;
    }
    if (!draft) return;
    const [X, Y] = place(e), at = frac(X, Y), tool = o.tool(), el = shape(tool, at), was = draft; draft = null;
    const long = Math.hypot(X - was.X, Y - was.Y);
    if (cancelled || long < 9 || (tool === "zone" && (el.w < 0.02 || el.h < 0.02))) {
      if (!cancelled && was.hit && long < 9) { chosen = was.hit.el; o.render(); show(was.hit.el, true); return; }   // a click, not a line: open its card
      o.render(); return;
    }
    remember(); o.lines().push(el); done();
    if (o.connect && MOVES.includes(tool) && !was.from) showMessage("This line didn't start on a player or ball, so it won't carry over to the next step. Start the drag right on the dot.", "error");
  }
  canvas.addEventListener("pointerup", (e) => release(e, false));
  canvas.addEventListener("pointercancel", (e) => release(e, true));
  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (e.key === "Escape") { if (card) { close(); chosen = null; o.render(); } return; }
    if ((e.key !== "Delete" && e.key !== "Backspace") || ["INPUT", "TEXTAREA", "SELECT"].includes(tag) || !selected()) return;
    e.preventDefault(); remove();
  });

  // ============================================================================
  // 5. THE LITTLE CARD OF AN ELEMENT
  // Passing over something says what it is and offers to change or delete it; a click opens everything that can be changed.
  // ============================================================================
  const button = (cls, text, label, onClick) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = text; if (label) { b.title = label; b.setAttribute("aria-label", label); } b.addEventListener("click", onClick); return b; };
  const row = (...kids) => { const d = document.createElement("div"); d.className = "ce-row"; d.append(...kids); return d; };
  function show(el, open) {
    if (!all().includes(el)) return;
    close(); cardFor = el;
    card = document.createElement("div"); card.className = "ce-card" + (open ? " open" : ""); card.setAttribute("role", "group"); card.setAttribute("aria-label", _t(NAMES[el.type]));
    card.addEventListener("pointerenter", () => clearTimeout(timer));
    card.addEventListener("pointerleave", () => { if (card && !card.classList.contains("open")) closeSoon(); });
    const title = document.createElement("strong"); title.className = "ce-title";
    title.textContent = _t(NAMES[el.type]) + (NUMBERED.includes(el.type) && el.label ? " " + el.label : "");
    const head = row(title);
    if (!open) head.append(button("ce-btn", "✎", _t("Edit"), () => { chosen = el; o.render(); show(el, true); }));
    head.append(button("ce-btn ce-del", "🗑", _t("Delete"), () => remove(el)));
    if (open) head.append(button("ce-btn", "✕", _t("Close"), () => { close(); chosen = null; o.render(); }));
    card.append(head);
    if (open) details(el);
    document.body.append(card); put();
  }
  function change(el, fn, again) { remember(); fn(); done(); if (again) show(el, true); }
  function details(el) {
    if (NUMBERED.includes(el.type)) {
      const chips = [1, 2, 3, 4, 5, 6].map((n) => button("ce-chip" + (String(el.label) === String(n) ? " on" : ""), String(n), "", () => change(el, () => { el.label = String(n); }, true)));
      card.append(row(...chips));
      const other = document.createElement("input"); other.type = "text"; other.maxLength = 3; other.className = "ce-input"; other.placeholder = _t("Other"); other.setAttribute("aria-label", _t("Number or initials"));
      if (!/^[1-6]$/.test(el.label || "")) other.value = el.label || "";
      other.addEventListener("change", () => change(el, () => { el.label = other.value.trim(); }, true));
      other.addEventListener("keydown", (e) => { if (e.key === "Enter") other.blur(); });
      card.append(row(other, ...NUMBERED.map((k) => button("ce-chip" + (el.type === k ? " on" : ""), _t(NAMES[k]), "", () => { if (el.type !== k) change(el, () => { el.type = k; }, true); }))));
    } else if (el.type === "text") {
      const words = document.createElement("input"); words.type = "text"; words.maxLength = TEXT_MAX; words.className = "ce-input ce-wide"; words.value = el.text || ""; words.setAttribute("aria-label", _t("Free text"));
      words.addEventListener("change", () => { const t = words.value.replace(/\s+/g, " ").trim(); if (t) change(el, () => { el.text = t; }); else remove(el); });
      words.addEventListener("keydown", (e) => { if (e.key === "Enter") { words.blur(); close(); } });
      card.append(row(words));
    } else if (el.points) {
      const kinds = document.createElement("select"); kinds.className = "ce-input ce-wide"; kinds.setAttribute("aria-label", _t("Type of line"));
      LINE_KINDS.slice(0, 3).concat("screen", LINE_KINDS.slice(3)).forEach((k) => { const op = document.createElement("option"); op.value = k; op.textContent = _t(NAMES[k]); kinds.append(op); });
      kinds.value = el.type;
      kinds.addEventListener("change", () => change(el, () => {
        el.type = kinds.value;
        if (o.connect) { const who = starter(...el.points[0], el.type); if (who) { el.pointId = who.id; el.points[0] = [who.x, who.y]; } }   // a pass moves the ball, a run moves the player
      }, true));
      card.append(row(kinds));
    }
    card.append(row(...[["#141414", "Black"], ["#c9002b", "Red"], ["#1560bd", "Blue"], ["#1e7a3c", "Green"]].map(([c, name]) => {
      const b = button("ce-colour" + ((el.color || "#141414") === c ? " on" : ""), "", _t(name), () => change(el, () => { el.color = c; }, true)); b.style.background = c; return b;
    })));
  }
  /** Above the element, or below it if there is no room, and always inside the screen. */
  function put() {
    if (!card || !cardFor) return;
    const r = canvas.getBoundingClientRect(), [w] = size(), k = r.width / w, el = cardFor;
    const box = el.points ? ends(el).map((p) => px(...p)) : el.type === "zone" ? [px(el.x, el.y), px(el.x + el.w, el.y + el.h)] : [px(el.x, el.y)];
    const gap = el.points || el.type === "zone" ? 8 : 20, xs = box.map((p) => p[0]), ys = box.map((p) => p[1]);
    const cx = r.left + (Math.min(...xs) + Math.max(...xs)) / 2 * k, top = r.top + (Math.min(...ys) - gap) * k, bottom = r.top + (Math.max(...ys) + gap) * k;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    card.style.left = Math.max(8, Math.min(document.documentElement.clientWidth - cw - 8, cx - cw / 2)) + "px";
    card.style.top = (top - ch >= 8 ? top - ch : Math.min(window.innerHeight - ch - 8, bottom)) + "px";
  }
  function close() { clearTimeout(timer); if (card) { const c = card; card = null; cardFor = null; c.remove(); } }
  function closeSoon() { clearTimeout(timer); timer = setTimeout(close, 300); }
  window.addEventListener("scroll", put, true);
  document.addEventListener("pointerdown", (e) => { if (card && e.target !== canvas && !card.contains(e.target)) close(); });

  // ============================================================================
  // 6. RINGS AND HANDLES, AND THE SIZE ON SCREEN
  // The court takes the room there is, up to twice its size, and never more than what fits in the height of the screen.
  // ============================================================================
  function paint(ctx) {
    const ring = (el, strong) => {
      ctx.save(); ctx.strokeStyle = "#ec6718"; ctx.fillStyle = "#fff"; ctx.lineWidth = strong ? 2 : 1.6; ctx.globalAlpha = strong ? 1 : 0.6;
      if (el.points && el.points.length > 1) {
        const [a, z] = ends(el).map((p) => px(...p));
        ctx.globalAlpha = strong ? 0.4 : 0.25; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...z); ctx.stroke();
        ctx.globalAlpha = 1; ctx.lineWidth = 1.6; [a, z].forEach((p) => { ctx.beginPath(); ctx.arc(p[0], p[1], 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
      } else if (el.type === "zone") {
        const [x, y] = px(el.x, el.y), [x2, y2] = px(el.x + el.w, el.y + el.h);
        ctx.strokeRect(x - 2, y - 2, x2 - x + 4, y2 - y + 4); ctx.globalAlpha = 1; ctx.fillRect(x2 - 4, y2 - 4, 8, 8); ctx.strokeRect(x2 - 4, y2 - 4, 8, 8);
      } else if (el.type === "text") { const [x, y] = px(el.x, el.y), b = diagramTextBox(el); ctx.strokeRect(x - b.w / 2 - 3, y - b.h / 2 - 3, b.w + 6, b.h + 6); }
      else { const [x, y] = px(el.x, el.y); ctx.beginPath(); ctx.arc(x, y, el.type === "defender" ? 19 : 15.5, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
    };
    if (hover && !all().includes(hover)) hover = null;
    if (cardFor && !all().includes(cardFor)) close();
    if (hover && hover !== chosen) ring(hover, false);
    if (selected()) ring(chosen, true);
  }
  let ctxNow = null;
  function context() { return ctxNow || canvas.getContext("2d"); }
  function room() {
    const box = canvas.parentElement, st = getComputedStyle(box), [w, h] = size(), wide = box.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
    return wide > 0 ? Math.min(2, wide / w, Math.max(400, window.innerHeight * 0.8) / h) : 1;
  }
  /** Sets the canvas to this kind of court. `ratio`: pixels of the file when it is being exported. */
  function fit(ratio) { const [w, h] = size(); close(); ctxNow = setupHiDPICanvas(canvas, w, h, room(), ratio); return ctxNow; }
  let last = 0;
  if (window.ResizeObserver) new ResizeObserver(() => { const wide = canvas.parentElement.clientWidth; if (!wide || wide === last || locked()) return; last = wide; fit(); o.render(); }).observe(canvas.parentElement);
  pivotOnCourtTeam(canvas, () => { if (!locked()) o.render(); });

  return { selected, select: (el) => { chosen = el; o.render(); }, remove, undo, clear, paint, context, fit, close };
}
