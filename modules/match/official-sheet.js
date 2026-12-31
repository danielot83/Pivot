/*
 * modules/match/official-sheet.js
 *
 * Reads an official match: the electronic score sheet of Swiss Basketball (the PDF made by NBN23) and the data of
 * Basketplan. It only reads and joins; match.js (section 29) puts the result into the form. No AI, and the PDF never
 * leaves the browser.
 *
 * Contents of this file (search for the title):
 *   1. The places of the sheet
 *   2. From the texts of the sheet to a match
 *   3. Opening the PDF
 *   4. Asking for a match of Basketplan
 *   5. Joining the web and the sheet
 *
 * A match here: { number, date, competition, location, referees: [], warnings: [], sides: [home, guest] }, and a side:
 * { name, score, players: [{ name, licence (whole) or licenceEnd (3 figures), number, started, fouls, points, made_1… }] }.
 * What nobody wrote down is null or missing, never 0.
 */

// ============================================================================
// 1. THE PLACES OF THE SHEET
// The PDF holds real text, always in the same places, so everything is found by its position (points, from the top left
// corner of an A4). The language of the sheet does not matter.
// ============================================================================
const PIVOT_SHEET = {
  width: 595.92, middle: 415,   // the players of team A are above the middle, the ones of team B below
  licence: [18, 34], name: [45, 128], number: [128, 147], court: [147, 160], fouls: [160, 250],
  starter: 149.6,               // the X inside a circle (starting five) is drawn a little more to the left
  score: { a: 292.8, b: 311.8, column: 77.45, lines: 40, top: 128.2, line: 12 },   // running score: 4 columns of 40 numbers
};

// ============================================================================
// 2. FROM THE TEXTS OF THE SHEET TO A MATCH
// ============================================================================

/** texts: [{ s, x, y, w, h }]. Returns the match, or null if it is not one of these sheets. */
function pivotSheetFromTexts(texts) {
  const P = PIVOT_SHEET, middle = (t) => t.x + t.w / 2, near = (a, b, d) => Math.abs(a - b) <= d;
  const at = (x, y, dx = 4, dy = 3) => { const t = texts.find((q) => near(q.x, x, dx) && near(q.y, y, dy)); return t ? t.s : ""; };
  const lineY = (n) => P.score.top + ((n - 1) % P.score.lines) * P.score.line, columnX = (n) => Math.floor((n - 1) / P.score.lines) * P.score.column;
  const digits = texts.filter((t) => /^\d{1,3}$/.test(t.s));
  // It is this sheet when the printed numbers of the running score are in their places
  if (![1, 2, 40, 41, 80, 160].every((n) => digits.some((t) => t.s === String(n) && near(middle(t), P.score.a + columnX(n), 4) && near(t.y, lineY(n), 4)))) return null;

  const warnings = [], within = (t, [a, b]) => t.x >= a && t.x < b;
  const rows = texts.filter((t) => /^\(\d{3}\)/.test(t.s) && within(t, P.licence)).map((l) => {
    const row = texts.filter((t) => near(t.y, l.y, 3.2)), number = row.find((t) => within(t, P.number) && /^\d{1,2}$/.test(t.s));
    const name = [l.s.slice(5), ...row.filter((t) => within(t, P.name)).sort((a, b) => a.x - b.x).map((t) => t.s)].join(" ")   // sometimes the PDF joins the licence and the name
     .replace(/\(CAP\)/i, "").replace(/\s+/g, " ").trim();
    if (!number || !name) return null;
    const cross = row.find((t) => within(t, P.court) && /^x$/i.test(t.s));
    // Each foul is a letter (P, T, U, D…); the small figure after it is the number of free throws
    return { side: l.y < P.middle ? 0 : 1, name, licenceEnd: l.s.slice(1, 4), number: number.s, played: !!cross, started: !!cross && cross.x < P.starter,
      fouls: row.filter((t) => within(t, P.fouls) && /^[A-Z]{1,2}$/.test(t.s)).length, points: 0, made_1: 0, made_2: 0, made_3: 0 };
  }).filter(Boolean);

  const sides = [0, 1].map((side) => {
    const players = rows.filter((r) => r.side === side).map(({ side: _, ...p }) => p);
    // Running score: next to the new total stands the number of the player who scored. The difference is the basket.
    let before = 0;
    for (let n = 1; n <= P.score.lines * 4; n++) {
      const x = columnX(n) + (side ? P.score.b : P.score.a);
      const t = digits.find((q) => { const d = (middle(q) - x) * (side ? 1 : -1); return d > 8 && d < 25 && near(q.y, lineY(n), 4); });
      if (!t) continue;
      const basket = n - before, who = players.find((p) => p.number === t.s); before = n;
      if (basket > 3 || !who) { warnings.push("basket"); continue; }
      who.points += basket; who["made_" + basket]++;
    }
    const written = at(324.5, side ? 693.7 : 677.2, 8), score = /^\d+$/.test(written) ? Number(written) : before;
    if (score !== before) warnings.push("score");
    if (players.filter((p) => p.started).length !== 5) players.forEach((p) => { p.started = null; });   // not clear: better empty than wrong
    return { name: at(side ? 363.3 : 84.1, 51.7), score, players };
  });
  if (sides.some((s) => !s.players.length)) return null;
  const day = at(305.4, 69).match(/^(\d\d)\/(\d\d)\/(\d{4})$/);
  return { number: at(73.9, 86.2) || null, date: day ? `${day[3]}-${day[2]}-${day[1]}` : null, competition: at(82.2, 69) || null, location: null,
    referees: [at(178.1, 86.2), at(318.5, 86.2), at(467.9, 86.2)].filter(Boolean), sides, warnings: [...new Set(warnings)] };
}

// ============================================================================
// 3. OPENING THE PDF
// ============================================================================

/** bytes: the PDF. Returns { game }, or { problem: text for the person }. */
async function pivotReadSheet(bytes) {
  const other = "This PDF isn't an electronic score sheet of Swiss Basketball (NBN23), or it is a scan — it can't be read.";
  if (!(await pivotLoadLib("pdfread"))) return { problem: "" };   // the message was already shown
  let doc = null;
  try {
    doc = await window.pdfjsLib.getDocument({ data: bytes, isEvalSupported: false }).promise;
    const page = await doc.getPage(1), view = page.getViewport({ scale: 1 }), k = PIVOT_SHEET.width / view.width;
    const texts = (await page.getTextContent()).items.filter((i) => i.str && i.str.trim())
      .map((i) => ({ s: i.str.trim(), x: i.transform[4] * k, y: (view.height - i.transform[5]) * k, w: i.width * k, h: i.height * k }));
    const game = pivotSheetFromTexts(texts);
    return game ? { game } : { problem: other };
  } catch (e) { console.error(e); return { problem: other }; }
  finally { if (doc) doc.loadingTask.destroy(); }
}

// ============================================================================
// 4. ASKING FOR A MATCH OF BASKETPLAN
// Through the function "basketplan" of Supabase (database/functions/basketplan.ts): one match, the one of the link.
// ============================================================================

/** The number of the match in a link of Basketplan, or a number alone. Otherwise "". */
function pivotBasketplanId(text) {
  const t = String(text || "").trim();
  return (t.match(/^\d{4,9}$/) || t.match(/^(?:https?:\/\/)?(?:www\.)?basketplan\.ch\/\S*[?&]gameId=(\d{1,9})(?:\D|$)/i) || []).slice(-1)[0] || "";
}

/** Returns { game }, already joined with its sheet, or { problem: text for the person }. */
async function pivotAskBasketplan(id) {
  const general = "Basketplan didn't answer — try again in a moment, or use the PDF of the sheet.";
  const why = { not_allowed: "Your account can't use this button.", not_found: "Basketplan doesn't have that match — check the link.", game: "Basketplan doesn't have that match — check the link." };
  try {
    const { data, error } = await supabaseClient.functions.invoke("basketplan", { body: { game: id } });
    if (error || !data || !data.game) { let code = ""; try { code = (await error.context.json()).error; } catch (e) { /* no answer from the function */ } return { problem: why[code] || general }; }
    if (!data.pdf) return { game: pivotJoinGame(data.game, null) };
    const sheet = await pivotReadSheet(Uint8Array.from(atob(data.pdf), (c) => c.charCodeAt(0)));
    return { game: pivotJoinGame(data.game, sheet.game || null) };
  } catch (e) { console.error(e); return { problem: general }; }
}

// ============================================================================
// 5. JOINING THE WEB AND THE SHEET
// The web has whole names and licences, and the numbers of the professional leagues. The sheet has what the web leaves
// empty in the youth leagues: shirt numbers, baskets, fouls and starting five.
// ============================================================================
function pivotJoinGame(web, sheet) {
  const warnings = sheet ? [...sheet.warnings] : web.sides.some((s) => s.score != null) ? ["no-sheet"] : [];
  const sides = web.sides.map((side, i) => {
    const rows = sheet ? [...sheet.sides[i].players] : [];
    if (sheet && side.score != null && side.score !== sheet.sides[i].score) warnings.push("score");
    const take = (test) => { const found = rows.filter(test); if (found.length !== 1) return null; rows.splice(rows.indexOf(found[0]), 1); return found[0]; };
    const players = side.players.map((p) => {
      const paper = take((r) => p.licence && p.licence.endsWith(r.licenceEnd) && (!p.number || p.number === r.number)) || take((r) => p.number && p.number === r.number);
      if (!paper) return { ...p, played: p.points > 0 || p.minutes > 0, started: p.started || null };
      if (p.points != null && p.points !== paper.points) warnings.push("points");
      const both = { ...paper, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v != null && v !== "")) };
      return { ...both, played: paper.played || p.points > 0 || p.minutes > 0, started: p.started || paper.started };
    });
    return { name: side.name, score: side.score ?? (sheet ? sheet.sides[i].score : null), players: [...players, ...rows] };
  });
  return { ...web, sides, warnings: [...new Set(warnings)] };
}
