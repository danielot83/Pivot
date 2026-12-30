/*
 * shared/basketball/court-diagram.js
 *
 * Court drawing engine shared by the Exercise creator, Play design, the Library and the Playbook. A
 * change here changes all of them.
 *
 * Contents of this file (search for the title):
 *   1. Names, sizes, colours and tools
 *   2. Court background
 *   3. Lines, screens and zones
 *   4. Players, ball and objects
 *   5. Free text
 *   6. Elements, and the toolbar
 *   7. Name and logo on the court, and ready-made pictures
 *
 * Drawing with the mouse or the finger is in court-editor.js.
 */

// ============================================================================
// 1. NAMES, SIZES, COLOURS AND TOOLS
// Court types, canvas sizes, line types and the buttons of the toolbar.
// ============================================================================
const COURT_IDS = ["court_1", "court_2", "court_3", "court_4", "court_5"];
// Nico (coach), vía Dani, 2026-09-16: "Step 1/2/3" confundía -- cada uno
// es un DIAGRAMA de cancha independiente (no un paso obligatorio de una
// secuencia), así que "Step" sonaba a que había que rellenarlos en orden.
// Renombrado a "Diagram N" -- distinto a los "Step N" de play_design.html
// (esos sí son pasos de una jugada, un concepto distinto, no tocado).
const COURT_LABELS = ["Diagram 1", "Diagram 2", "Diagram 3", "Diagram 4 (vertical)", "Diagram 5 (full court)"];
const COURT_TYPES = { court_1: "half", court_2: "half", court_3: "half", court_4: "vertical", court_5: "full" };

// Drawings keep each position as a fraction (0 to 1) of the COURT, from line to line. Around it there is a strip of floor,
// so that a throw-in can be drawn outside the lines: there the fraction is a little under 0 or over 1.
// w, h: the whole picture · x, y: where the court starts · cw, ch: the court · m: pixels of one metre.
// The half court also shows a bit of the other half, so that the whole centre circle and its logo are seen.
const COURT_BOX = {
  half: { w: 342, h: 347, x: 21, y: 46, cw: 300, ch: 280, m: 20 },
  vertical: { w: 261, h: 456, x: 18, y: 18, cw: 225, ch: 420, m: 15 },
  full: { w: 456, h: 261, x: 18, y: 18, cw: 420, ch: 225, m: 15 },
};
const CANVAS_SIZES = { half: [342, 347], vertical: [261, 456], full: [456, 261] };
/** From a fraction of the court to pixels of a picture of w x h. */
function courtToPx(courtType, w, h) {
  const b = COURT_BOX[courtType] || COURT_BOX.half;
  return (x, y) => [(b.x + x * b.cw) * w / b.w, (b.y + y * b.ch) * h / b.h];
}
/** And back. The result never leaves the picture. */
function courtFromPx(courtType, w, h) {
  const b = COURT_BOX[courtType] || COURT_BOX.half, keep = (v, max) => Math.min(max - 9, Math.max(9, v));
  return (px, py) => ({ x: (keep(px * b.w / w, b.w) - b.x) / b.cw, y: (keep(py * b.h / h, b.h) - b.y) / b.ch });
}

const LINE_KINDS = ["arrow", "dribble", "pass", "shot", "fake_move", "fake_pass", "fake_shot"];

// Les 17 outils exacts de court_editor.py (app de bureau), répartis sur
// trois rangées pour l'affichage.
const TOOLS_ROW1 = [["select","Move/Select"],["player","Attacker"],["defender","Defender"],["coach","Coach (C)"],["ball","Ball"],["cone","Cone"],["post","Post"],["handoff","Handoff (#)"]];
const TOOLS_ROW2 = [["arrow","Movement (no ball)"],["dribble","Movement (dribble)"],["pass","Pass (dashed)"],["screen","Screen"],["zone","Highlighted zone"]];
const TOOLS_ROW3 = [["shot","Shot/finish (double line)"],["fake_move","Fake move"],["fake_pass","Fake pass"],["fake_shot","Fake shot"]];
// Texto libre sobre la pista (solo lo piden las pantallas que lo gestionan: buildSharedToolbar(..., { text: true })).
const TOOL_TEXT = ["text","Free text"];

// ============================================================================
// 2. COURT BACKGROUND
// Prepares a sharp canvas and draws each kind of court with the measures of the official FIBA rules.
// ============================================================================

/** Prepares a canvas that looks sharp on every screen and returns its 2D context. The code that draws always works in
    cssW x cssH; `scale` only shows the picture larger or smaller, and `ratio` is how many real pixels each one has. */
function setupHiDPICanvas(canvas, cssW, cssH, scale, ratio) {
  scale = scale || 1; ratio = ratio || (window.devicePixelRatio || 1) * scale;
  canvas.style.width = Math.round(cssW * scale) + "px";
  canvas.style.height = Math.round(cssH * scale) + "px";
  canvas.width = Math.round(cssW * ratio);
  canvas.height = Math.round(cssH * ratio);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return ctx;
}

const COURT_COLOURS = { around: "#e6e9f0", floor: "#fffdfa", key: "#fbe6d8", circle: "#fdf2ea", line: "#7d8396", name: "#5b6178", board: "#3a3f52", ring: "#e2571b" };

/** Half a court with the measures of the Official Basketball Rules 2026 of FIBA (article 2, diagrams 1 to 4), in metres. The origin is the middle of the endline and y goes
    towards the centre line. Lines are 5 cm wide and are drawn along their middle. */
function drawFibaHalf(ctx) {
  const L = 0.05, H = L / 2, line = (...p) => { ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
  const HOOP = 1.575;
  ctx.fillStyle = COURT_COLOURS.key; ctx.fillRect(-2.45, 0, 4.9, 5.8);
  ctx.fillStyle = COURT_COLOURS.circle; ctx.beginPath(); ctx.arc(0, 5.8 - H, 1.8, 0, Math.PI); ctx.fill();
  // restricted area, free-throw line and its semi-circle
  line([-2.45 + H, 0], [-2.45 + H, 5.8 - H], [2.45 - H, 5.8 - H], [2.45 - H, 0]);
  ctx.beginPath(); ctx.arc(0, 5.8 - H, 1.8 - H, 0, Math.PI); ctx.stroke();
  // places for the free-throw rebounds: the first line at 1.75 m, places of 0.85 m between lines, and a neutral block of 0.40 m
  [-1, 1].forEach((s) => {
    [1.75, 3.9, 4.8].forEach((y) => line([s * 2.45, y + H], [s * 2.55, y + H]));
    ctx.fillStyle = COURT_COLOURS.line; ctx.fillRect(s > 0 ? 2.45 : -2.55, 2.65, 0.1, 0.4);
  });
  // three-point line: two straight lines at 0.90 m from the sidelines, and an arc of 6.75 m around the basket
  const x3 = 7.5 - 0.9 - H, r3 = 6.75 - H, a = Math.acos(x3 / r3);
  ctx.beginPath(); ctx.moveTo(x3, 0); ctx.lineTo(x3, HOOP + r3 * Math.sin(a)); ctx.arc(0, HOOP, r3, a, Math.PI - a); ctx.lineTo(-x3, 0); ctx.stroke();
  // no-charge semi-circle, up to the front of the backboard
  ctx.beginPath(); ctx.moveTo(1.25 + H, 1.2); ctx.lineTo(1.25 + H, HOOP); ctx.arc(0, HOOP, 1.25 + H, 0, Math.PI); ctx.lineTo(-1.25 - H, 1.2); ctx.stroke();
  // backboard (1.80 m wide, 1.20 m from the endline) and ring (0.45 m)
  ctx.save();
  ctx.strokeStyle = COURT_COLOURS.board; ctx.lineWidth = 0.09; line([-0.9, 1.2 - 0.045], [0.9, 1.2 - 0.045]);
  ctx.strokeStyle = COURT_COLOURS.ring; ctx.lineWidth = 0.075; line([0, 1.2], [0, HOOP - 0.225]);
  ctx.beginPath(); ctx.arc(0, HOOP, 0.225, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

/** The court, with the logo in the centre circle and the name along one side (see 7). */
function drawCourtBackground(ctx, canvas, courtType, cssW, cssH) {
  const b = COURT_BOX[courtType] || COURT_BOX.half, w = cssW || b.w, h = cssH || b.h, half = b === COURT_BOX.half, H = 0.025;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.scale(w / b.w, h / b.h);
  ctx.fillStyle = COURT_COLOURS.around; ctx.fillRect(0, 0, b.w, b.h);
  ctx.fillStyle = COURT_COLOURS.floor; ctx.fillRect(b.x, half ? 0 : b.y, b.cw, half ? b.y + b.ch : b.ch);
  // From here on, metres: the origin is the middle of the court and the baskets are up and down (the long court is turned).
  ctx.save();
  if (half) ctx.translate(b.x + b.cw / 2, b.y);
  else { ctx.translate(b.w / 2, b.h / 2); if (b === COURT_BOX.full) ctx.rotate(-Math.PI / 2); }
  ctx.scale(b.m, b.m);
  ctx.strokeStyle = COURT_COLOURS.line; ctx.lineWidth = Math.max(0.05, 1 / b.m); ctx.lineJoin = "miter";
  ctx.save(); ctx.translate(0, 14); ctx.scale(1, -1); drawFibaHalf(ctx); ctx.restore();
  if (!half) { ctx.save(); ctx.translate(0, -14); drawFibaHalf(ctx); ctx.restore(); }
  // centre line and circle
  ctx.fillStyle = COURT_COLOURS.circle; ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-7.65, 0); ctx.lineTo(7.65, 0); ctx.stroke();
  if (courtBrand.logo) { ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill(); }   // the line does not cross the logo
  ctx.beginPath(); ctx.arc(0, 0, 1.8 - H, 0, Math.PI * 2); ctx.stroke();
  // sidelines and endlines, with the throw-in marks (8.325 m from the endline)
  const top = half ? -b.y / b.m : -14 - H;
  ctx.beginPath(); ctx.moveTo(-7.5 - H, top); ctx.lineTo(-7.5 - H, 14 + H); ctx.lineTo(7.5 + H, 14 + H); ctx.lineTo(7.5 + H, top); if (!half) ctx.closePath(); ctx.stroke();
  [[1, 1], [-1, 1]].concat(half ? [] : [[1, -1], [-1, -1]]).forEach(([sx, sy]) => { const y = sy * (14 - 8.325 + H); ctx.beginPath(); ctx.moveTo(sx * 7.5, y); ctx.lineTo(sx * 7.65, y); ctx.stroke(); });
  ctx.restore();
  // the logo, always upright
  if (courtBrand.logo) {
    const cx = half ? b.x + b.cw / 2 : b.w / 2, cy = half ? b.y : b.h / 2, img = courtBrand.logo, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const k = 1.6 * b.m * 2 / Math.hypot(iw, ih);
    ctx.save(); ctx.globalAlpha = 0.92; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, cx - iw * k / 2, cy - ih * k / 2, iw * k, ih * k); ctx.restore();
  }
  if (courtBrand.name) {
    const text = courtBrand.name.toUpperCase(), room = (b === COURT_BOX.full ? b.cw : b.ch) - 20;
    ctx.save();
    if (b === COURT_BOX.full) ctx.translate(b.w / 2, b.h - b.y / 2 + 0.5); else { ctx.translate(b.x / 2 - 0.5, b.y + b.ch / 2); ctx.rotate(-Math.PI / 2); }
    ctx.fillStyle = COURT_COLOURS.name; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    let size = 9.5; const font = () => { ctx.font = `700 ${size}px Sora, Inter, sans-serif`; try { ctx.letterSpacing = size * 0.22 + "px"; } catch (e) { /* older browsers: normal spacing */ } };
    font(); while (size > 5 && ctx.measureText(text).width > room) { size -= 0.5; font(); }
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
  canvas.pivotCourt = { type: courtType, w, h };   // the players and the texts look at it
}

// ============================================================================
// 3. LINES, SCREENS AND ZONES
// Movement, dribble, pass and shot lines, screens and highlighted areas.
// ============================================================================

/** Dessine un élément de type ligne (arrow/dribble/pass/shot/fake_*). `progress` (0-1) pour l'animation, 1 par défaut. */
function drawLineElement(ctx, toPx, el, progress) {
  progress = progress === undefined ? 1 : progress;
  const pts = el.points || [[el.fromX, el.fromY], [el.toX, el.toY]];
  const [fx, fy] = toPx(pts[0][0], pts[0][1]);
  const [tx0, ty0] = toPx(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  const tx = fx + (tx0 - fx) * progress, ty = fy + (ty0 - fy) * progress;
  const color = el.color || "#141414";
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = el.type === "shot" ? 1.2 : 1.6; ctx.lineJoin = "round";

  if (el.type === "pass" || el.type === "fake_pass") ctx.setLineDash([5, 4]);
  else ctx.setLineDash([]);

  if (el.type === "dribble") {
    // a smooth wave that ends in a short straight piece, so that the arrow head sits well on it
    const len = Math.hypot(tx - fx, ty - fy) || 1, ux = (tx - fx) / len, uy = (ty - fy) / len, wave = Math.max(0, len - 12), turns = Math.max(1, Math.round(wave / 13));
    ctx.beginPath(); ctx.moveTo(fx, fy);
    for (let d = 1; d <= wave; d += 1) { const off = Math.sin((d / wave) * turns * Math.PI * 2) * 3.2; ctx.lineTo(fx + ux * d - uy * off, fy + uy * d + ux * off); }
    ctx.lineTo(tx - ux * 5, ty - uy * 5); ctx.stroke();
  } else if (el.type === "shot") {
    const angle = Math.atan2(ty - fy, tx - fx), perp = angle + Math.PI / 2, off = 2.2;
    ctx.beginPath(); ctx.moveTo(fx + Math.cos(perp) * off, fy + Math.sin(perp) * off); ctx.lineTo(tx + Math.cos(perp) * off, ty + Math.sin(perp) * off); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(fx - Math.cos(perp) * off, fy - Math.sin(perp) * off); ctx.lineTo(tx - Math.cos(perp) * off, ty - Math.sin(perp) * off); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(tx, ty); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineJoin = "miter";
  if (el.type && el.type.startsWith("fake_") && progress > 0.6) {   // two short strokes across the middle: it is a fake
    const g = Math.atan2(ty - fy, tx - fx), mx = (fx + tx) / 2, my = (fy + ty) / 2;
    [-1.8, 1.8].forEach((d) => { const x = mx + Math.cos(g) * d, y = my + Math.sin(g) * d, long = Math.min(5.5, Math.hypot(tx - fx, ty - fy) * 0.17), c = Math.cos(g + 1.15) * long, s = Math.sin(g + 1.15) * long; ctx.beginPath(); ctx.moveTo(x - c, y - s); ctx.lineTo(x + c, y + s); ctx.stroke(); });
  }

  if (el.type !== "shot" && progress > 0.05) {
    const angle = Math.atan2(ty - fy, tx - fx), ah = 8;
    ctx.beginPath(); ctx.moveTo(tx, ty);
    ctx.lineTo(tx - ah * Math.cos(angle - 0.4), ty - ah * Math.sin(angle - 0.4));
    ctx.lineTo(tx - ah * Math.cos(angle + 0.4), ty - ah * Math.sin(angle + 0.4));
    ctx.closePath(); ctx.fill();
  }
}

/** Dessine une pantalla (écran) : trait + barre en T à la fin.
    `progress` (0-1) pour l'animation, 1 par défaut -- même convention que
    drawLineElement(). Avant, une pantalla se dessinait TOUJOURS en entier
    d'un coup, même pendant l'animation/le GIF : le trait et la barre en T
    apparaissaient instantanément à la position finale dès la 1ère frame,
    pendant que le joueur (lui) avançait progressivement image par image --
    donnant l'impression que "la pantalla aparece y el jugador se mueve o
    no se mueve, pero no hay movimiento" (Dani, 2026-10-19). Maintenant le
    trait grandit en même temps que le joueur avance, comme une flèche. */
function drawScreenElement(ctx, toPx, el, progress) {
  progress = progress === undefined ? 1 : progress;
  const pts = el.points || [[el.fromX, el.fromY], [el.toX, el.toY]];
  const color = el.color || "#141414";
  const [fx, fy] = toPx(pts[0][0], pts[0][1]);
  const [tx0, ty0] = toPx(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  const tx = fx + (tx0 - fx) * progress, ty = fy + (ty0 - fy) * progress;
  ctx.strokeStyle = color; ctx.lineWidth = 1.8;
  // Dani (2026-10-20): "en las animaciones se podrían borrar las líneas de
  // desplazamiento (salvo los tiros y el final del bloqueo)". Con
  // el.hideLine (solo lo pone la animación/GIF de play_design.html) NO se
  // dibuja el trazo del desplazamiento -- el jugador se mueve solo -- pero
  // sí la barra en T del final del bloqueo, que aparece cuando el jugador
  // ya llegó (progress >= 0.9) en vez de desde el primer cuadro.
  if (!el.hideLine) { ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(tx, ty); ctx.stroke(); }
  // La barra en T (donde se pone de verdad la pantalla) solo tiene
  // sentido una vez que el trazo ya llegó prácticamente al final -- igual
  // que la punta de flecha de drawLineElement, que tampoco se dibuja
  // desde el primer frame.
  if (progress > (el.hideLine ? 0.9 : 0.05)) {
    const angle = Math.atan2(ty - fy, tx - fx), perp = angle + Math.PI / 2, cap = 7;
    ctx.beginPath();
    ctx.moveTo(tx + Math.cos(perp) * cap, ty + Math.sin(perp) * cap);
    ctx.lineTo(tx - Math.cos(perp) * cap, ty - Math.sin(perp) * cap);
    ctx.stroke();
  }
}

/** Dessine une zone surlignée (rectangle semi-transparent). */
function drawZoneElement(ctx, toPx, canvas, el) {
  const [x, y] = toPx(el.x, el.y);
  const [x2, y2] = toPx(el.x + el.w, el.y + el.h);
  const w = x2 - x, h = y2 - y;
  ctx.fillStyle = (el.color || "#c9002b") + "33";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = el.color || "#c9002b"; ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
}

// ============================================================================
// 4. PLAYERS, BALL AND OBJECTS
// Circles, cones and the ball.
// ============================================================================

const POINT_R = 11.5;   // radius of a player

/** Where a defender looks: from the nearest basket towards the player. */
function defenderAngle(ctx, px, py) {
  const c = ctx.canvas.pivotCourt; if (!c) return -Math.PI / 2;
  const to = courtToPx(c.type, c.w, c.h), end = 1.575 / 14, far = end / 2;
  const hoops = c.type === "full" ? [to(far, 0.5), to(1 - far, 0.5)] : c.type === "vertical" ? [to(0.5, far), to(0.5, 1 - far)] : [to(0.5, 1 - end)];
  const [hx, hy] = hoops.sort((a, b) => Math.hypot(a[0] - px, a[1] - py) - Math.hypot(b[0] - px, b[1] - py))[0];
  return Math.hypot(px - hx, py - hy) < 6 ? -Math.PI / 2 : Math.atan2(py - hy, px - hx);
}

/** Dessine un élément "point" (player/defender/coach/cone/ball/post/handoff),
    avec une étiquette optionnelle (numéro ou initiales) pour player/defender. */
function drawPointElement(ctx, toPx, el) {
  const [px, py] = toPx(el.x, el.y);
  const color = el.color || "#141414";
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
  const label = el.label !== undefined && el.label !== null ? String(el.label) : (el.num !== undefined ? String(el.num) : "");
  const number = (fill) => {
    if (!label) return;
    const s = label.slice(0, 3);
    ctx.fillStyle = fill; ctx.font = `700 ${s.length > 2 ? 8.5 : 11.5}px Inter, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(s, px, py + 0.5);
  };
  const plain = !el.color || el.color === "#141414";   // no colour chosen: the ball and the cone have their own
  if (el.type === "player") {
    ctx.beginPath(); ctx.arc(px, py, POINT_R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2; ctx.stroke();
    number("#fff");
  } else if (el.type === "defender") {
    // an open circle with the arms up in front, away from the basket that is being defended
    const a = defenderAngle(ctx, px, py);
    ctx.lineCap = "round"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(px, py, POINT_R + 3.2, a - 1.15, a + 1.15); ctx.stroke();
    [-1.15, 1.15].forEach((d) => { const c = Math.cos(a + d), s = Math.sin(a + d), r = POINT_R + 3.2; ctx.beginPath(); ctx.moveTo(px + c * r, py + s * r); ctx.lineTo(px + c * r + Math.cos(a) * 4, py + s * r + Math.sin(a) * 4); ctx.stroke(); });
    ctx.lineCap = "butt"; ctx.lineWidth = 1.5; ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(px, py, POINT_R - 1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    number(color);
  } else if (el.type === "coach") {
    const r = 9.5; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.rect(px - r, py - r, r * 2, r * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.font = "700 12px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("C", px, py + 0.5);
  } else if (el.type === "cone") {
    const c = plain ? "#e8871e" : color; ctx.fillStyle = c; ctx.strokeStyle = c;
    ctx.beginPath(); ctx.moveTo(px - 1.6, py - 8); ctx.lineTo(px + 1.6, py - 8); ctx.lineTo(px + 5.6, py + 5); ctx.lineTo(px - 5.6, py + 5); ctx.closePath(); ctx.fill();
    ctx.fillRect(px - 8, py + 5, 16, 2.4);
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(px - 2.8, py - 3); ctx.lineTo(px + 2.8, py - 3); ctx.lineTo(px + 3.7, py); ctx.lineTo(px - 3.7, py); ctx.closePath(); ctx.fill();
  } else if (el.type === "ball") {
    const r = 6.5, seam = plain ? "#6e2c07" : "#fff"; ctx.fillStyle = plain ? "#ee7a2b" : color;
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.clip(); ctx.strokeStyle = seam; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(px - r, py); ctx.lineTo(px + r, py); ctx.moveTo(px, py - r); ctx.lineTo(px, py + r); ctx.stroke();
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(px + s * r * 1.45, py, r, 0, Math.PI * 2); ctx.stroke(); }); ctx.restore();
    ctx.strokeStyle = plain ? seam : color; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.stroke();
  } else if (el.type === "post") {
    ctx.fillRect(px - 6, py - 6, 12, 12); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1; ctx.strokeRect(px - 3.5, py - 3.5, 7, 7);
  } else if (el.type === "handoff") {
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color; ctx.font = "700 14px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("#", px, py + 0.5);
  } else if (el.type === "text") {
    drawTextElement(ctx, px, py, el, color);
  }
}

const POINT_KINDS = ["player", "defender", "coach", "cone", "ball", "post", "handoff", "text"];

// ============================================================================
// 5. FREE TEXT
// Wraps, measures and draws text boxes.
// ============================================================================

// ---- Texto libre: una anotación escrita sobre la pista (el.text, centrada en el.x/el.y).
const TEXT_FONT = "600 12px Inter, -apple-system, 'Segoe UI', Roboto, sans-serif";
const TEXT_MAX_CHARS = 22, TEXT_MAX_LINES = 4, TEXT_PAD_X = 6, TEXT_PAD_Y = 4, TEXT_LINE_H = 15;
let _textMeasureCtx = null;
/** Parte el texto en líneas de ~22 caracteres (respeta saltos de línea; máx. 4 líneas). */
function diagramTextLines(text) {
  const out = [];
  String(text == null ? "" : text).split(/\n/).forEach((para) => {
    let line = "";
    para.split(/\s+/).filter(Boolean).forEach((word) => {
      while (word.length > TEXT_MAX_CHARS) { if (line) { out.push(line); line = ""; } out.push(word.slice(0, TEXT_MAX_CHARS)); word = word.slice(TEXT_MAX_CHARS); }
      if (!line) line = word;
      else if ((line + " " + word).length <= TEXT_MAX_CHARS) line += " " + word;
      else { out.push(line); line = word; }
    });
    if (line) out.push(line);
  });
  if (out.length > TEXT_MAX_LINES) { out.length = TEXT_MAX_LINES; out[TEXT_MAX_LINES - 1] = out[TEXT_MAX_LINES - 1].replace(/.{0,2}$/, "…"); }
  return out;
}
/** Tamaño (px de lienzo) de la caja de un texto: lo usan el dibujo y la selección con el ratón. */
function diagramTextBox(el) {
  const lines = diagramTextLines(el.text);
  if (!_textMeasureCtx) { try { _textMeasureCtx = document.createElement("canvas").getContext("2d"); } catch (e) { _textMeasureCtx = null; } }
  let w = 0;
  if (_textMeasureCtx) { _textMeasureCtx.font = TEXT_FONT; lines.forEach((l) => { w = Math.max(w, _textMeasureCtx.measureText(l).width); }); }
  else lines.forEach((l) => { w = Math.max(w, l.length * 6.6); });
  return { lines, w: Math.ceil(w) + TEXT_PAD_X * 2, h: lines.length * TEXT_LINE_H + TEXT_PAD_Y * 2 - 2 };
}
function drawTextElement(ctx, px, py, el, color) {
  const b = diagramTextBox(el);
  if (!b.lines.length) return;
  // que la caja no se salga del lienzo
  const c = ctx.canvas.pivotCourt || { w: ctx.canvas.width, h: ctx.canvas.height }, cw = c.w, ch = c.h;
  const cx = Math.min(Math.max(px, b.w / 2 + 2), cw - b.w / 2 - 2), cy = Math.min(Math.max(py, b.h / 2 + 2), ch - b.h / 2 - 2);
  const x0 = cx - b.w / 2, y0 = cy - b.h / 2, r = 5;
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.strokeStyle = color; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0); ctx.lineTo(x0 + b.w - r, y0); ctx.quadraticCurveTo(x0 + b.w, y0, x0 + b.w, y0 + r);
  ctx.lineTo(x0 + b.w, y0 + b.h - r); ctx.quadraticCurveTo(x0 + b.w, y0 + b.h, x0 + b.w - r, y0 + b.h);
  ctx.lineTo(x0 + r, y0 + b.h); ctx.quadraticCurveTo(x0, y0 + b.h, x0, y0 + b.h - r);
  ctx.lineTo(x0, y0 + r); ctx.quadraticCurveTo(x0, y0, x0 + r, y0); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = color; ctx.font = TEXT_FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  b.lines.forEach((l, i) => ctx.fillText(l, cx, y0 + TEXT_PAD_Y + TEXT_LINE_H / 2 - 1 + i * TEXT_LINE_H));
  ctx.restore();
}

// ============================================================================
// 6. ELEMENTS, AND THE TOOLBAR
// Chooses the right function for each element, and builds the shared toolbar.
// ============================================================================

/** Dessine n'importe quel élément selon son type -- point, ligne, écran, ou zone. */
function drawDiagramElement(ctx, toPx, canvas, el, progress) {
  if (el.type === "zone") drawZoneElement(ctx, toPx, canvas, el);
  else if (el.type === "screen") drawScreenElement(ctx, toPx, el, progress);
  else if (LINE_KINDS.includes(el.type)) drawLineElement(ctx, toPx, el, progress);
  else if (POINT_KINDS.includes(el.type)) drawPointElement(ctx, toPx, el);
}

/** Draws many elements in the right order (areas, lines, people, texts). A line that arrives at a person stops at the
    edge of the circle, so that its arrow head is seen. */
function drawDiagramElements(ctx, toPx, canvas, elements) {
  const layer = (el) => (el.type === "zone" ? 0 : el.type === "text" ? 3 : el.points ? 1 : 2);
  const people = elements.filter((el) => ["player", "defender", "coach"].includes(el.type)).map((el) => toPx(el.x, el.y));
  elements.map((el, i) => [layer(el), i, el]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([, , el]) => {
    if (el.points && el.points.length > 1) {
      const a = toPx(...el.points[0]), z = toPx(...el.points[el.points.length - 1]), len = Math.hypot(z[0] - a[0], z[1] - a[1]), stop = POINT_R + 4;
      if (len > stop * 2 && people.some((p) => Math.hypot(p[0] - z[0], p[1] - z[1]) < POINT_R)) {
        const k = (len - stop) / len, pt = [a[0] + (z[0] - a[0]) * k, a[1] + (z[1] - a[1]) * k];
        drawDiagramElement(ctx, (x, y) => (x === "end" ? pt : toPx(x, y)), canvas, { ...el, points: [el.points[0], ["end", 0]] });
        return;
      }
    }
    drawDiagramElement(ctx, toPx, canvas, el, 1);
  });
}

/** Small picture of a tool, drawn like on the court. */
function toolIcon(kind) {
  const c = document.createElement("canvas"), S = 22, ctx = setupHiDPICanvas(c, S, S, 1, Math.max(2, window.devicePixelRatio || 1)), same = (x, y) => [x, y];
  c.className = "tool-icon"; c.setAttribute("aria-hidden", "true");
  if (kind === "select") { ctx.fillStyle = "#141414"; ctx.beginPath(); [[6, 3], [6, 17], [9.6, 13.8], [12, 19], [14.4, 18], [12, 12.8], [16.6, 12.4]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.fill(); return c; }
  if (kind === "text") { ctx.fillStyle = "#141414"; ctx.font = "700 15px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("T", 11, 12); return c; }
  if (kind === "zone") { drawZoneElement(ctx, same, c, { x: 3, y: 5, w: 16, h: 12 }); return c; }
  if (POINT_KINDS.includes(kind)) { const k = kind === "ball" ? 1.1 : 0.7; ctx.translate(11, kind === "defender" ? 13 : 11); ctx.scale(k, k); drawPointElement(ctx, same, { type: kind, x: 0, y: 0, label: kind === "player" || kind === "defender" ? "1" : "" }); return c; }
  drawDiagramElement(ctx, same, c, { type: kind, points: kind === "screen" ? [[3, 17], [16, 8]] : kind.startsWith("fake") ? [[1, 18], [21, 4]] : [[2, 17], [20, 5]] }, 1);
  return c;
}

/** Construit la barre d'outils des 17 outils dans les trois lignes fournies. */
function buildSharedToolbar(rowIds, onSelect, opts) {
  const rows = [TOOLS_ROW1, TOOLS_ROW2, TOOLS_ROW3.concat(opts && opts.text ? [TOOL_TEXT] : [])];
  rowIds.forEach((rowId, i) => {
    const row = document.getElementById(rowId);
    row.innerHTML = "";
    rows[i].forEach(([key, label]) => {
      const btn = document.createElement("button");
      btn.className = "tool-btn" + (key === "select" || key === "move" ? " active" : "");
      btn.textContent = label;
      btn.dataset.tool = key;
      btn.prepend(toolIcon(key));
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tool-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        onSelect(key);
      });
      row.appendChild(btn);
    });
  });
}

// ============================================================================
// 7. NAME AND LOGO ON THE COURT, AND READY-MADE PICTURES
// The name and the logo are the same for every court of the page. The logo of the team if it has one, or the club's.
// ============================================================================

const courtBrand = { name: "", logo: null };
const courtPictures = new Map();   // canvas on the page -> how to paint it again when the logo arrives
const courtLogos = {};

/** Says whose court it is. The pages call it with the club, and again when a team is chosen. */
async function pivotCourtTeam({ orgId, club, team }) {
  const key = orgId + "/" + (team || "");
  courtBrand.key = key; courtBrand.name = [club, team].filter(Boolean).join(" · ");
  repaintCourts();
  if (!orgId || typeof pivotClubLogo !== "function") return;
  if (!courtLogos[key]) courtLogos[key] = (async () => {
    const url = (team && await pivotClubLogo(orgId, `teams/${encodeURIComponent(team)}.png`)) || await pivotClubLogo(orgId);
    if (!url) return null;
    const img = new Image(); img.src = url;
    try { await img.decode(); return img; } catch (e) { return null; }
  })();
  const logo = await courtLogos[key];
  if (courtBrand.key !== key) return;   // another team was chosen meanwhile
  courtBrand.logo = logo; repaintCourts();
}
/** Paints `paint` again each time the name or the logo change, while the canvas is on the page. */
function pivotOnCourtTeam(canvas, paint) { courtPictures.set(canvas, paint); }
function repaintCourts() { courtPictures.forEach((paint, canvas) => { if (canvas.isConnected) paint(); else courtPictures.delete(canvas); }); }

/** Leaves the ball next to who has it, so that it does not hide the number. */
function courtBallBeside(ball, person, courtType) {
  const b = COURT_BOX[courtType] || COURT_BOX.half;
  if (Math.hypot((ball.x - person.x) * b.cw, (ball.y - person.y) * b.ch) >= 11) return;
  ball.x = person.x + (person.x > 0.95 ? -13 : 13) / b.cw; ball.y = person.y - 8 / b.ch;
}

/** Kind of court of one diagram of an exercise: the one chosen, or the usual one in older exercises. */
function pivotExerciseCourt(exercise, diagramId) { return (exercise.court_types && exercise.court_types[diagramId]) || COURT_TYPES[diagramId] || "half"; }

/** Paints a court with its drawing on a canvas of the page, `width` pixels wide. */
function pivotDrawCourt(canvas, courtType, elements, width) {
  const [w, h] = CANVAS_SIZES[courtType] || CANVAS_SIZES.half;
  const paint = () => { const ctx = setupHiDPICanvas(canvas, w, h, width / w); drawCourtBackground(ctx, canvas, courtType, w, h); drawDiagramElements(ctx, courtToPx(courtType, w, h), canvas, elements || []); };
  paint(); pivotOnCourtTeam(canvas, paint);
}

/** The same as a PNG picture, for a PDF. */
function pivotCourtPicture(courtType, elements, ratio) {
  const [w, h] = CANVAS_SIZES[courtType] || CANVAS_SIZES.half, canvas = document.createElement("canvas"), ctx = setupHiDPICanvas(canvas, w, h, 1, ratio);
  drawCourtBackground(ctx, canvas, courtType, w, h); drawDiagramElements(ctx, courtToPx(courtType, w, h), canvas, elements || []);
  return { url: canvas.toDataURL("image/png"), ar: w / h };
}
