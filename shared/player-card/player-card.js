/*
 * shared/player-card/player-card.js
 *
 * The player card: everything PlayPivot knows about one player, in one window that looks like the PDFs and
 * can be exported to PDF. It opens from any page: write the name of a player with pivotPlayerName(id, name)
 * and it comes out with the same small icon everywhere; a click opens the card. Read-only.
 *
 * Personal data (photo, address…) are apart, in player-private.js.
 * Needs: page-common.js, stat-measured.js, lazy-libs.js, i18n.js, customize.js and player-card.css.
 *
 * Contents of this file (search for the title):
 *   1. Name and icon
 *   2. Reading the data
 *   3. Window
 *   4. PDF
 */

// ============================================================================
// 1. NAME AND ICON
// The click is caught here once for every page, before the row or link around the name reacts to it.
// ============================================================================
const PIVOT_CARD_ICON = `<svg class="pc-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10.5" r="2.2"/><path d="M5.8 16.5c.5-1.8 1.7-2.7 3.2-2.7s2.7.9 3.2 2.7M15 9.5h3.2M15 13h3.2"/></svg>`;

// Without an id (a player who no longer exists) it is only text. An empty name gives the icon alone.
function pivotPlayerName(id, name) {
  if (!id) return escapeHtml(name);
  return `<button type="button" class="pc-open" data-player-card="${escapeHtml(id)}" title="${escapeHtml(_t("Open the player card"))}">${name ? `<span data-i18n-skip>${escapeHtml(name)}</span>` : ""}${PIVOT_CARD_ICON}</button>`;
}

document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-player-card]");
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  pivotOpenPlayerCard(b.dataset.playerCard);
}, true);

// ============================================================================
// 2. READING THE DATA
// Each part becomes { title, facts, tiles, tables, notes }, already translated. The window and the PDF draw the
// same parts, so they always say the same. A part that cannot be read says so instead of looking empty.
// ============================================================================
async function pivotCardRead(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

// The data that each club chose for its players (step107): [{ id, label }], or null if that step has not been run.
async function pivotClubPlayerFields(orgId) {
  const { data, error } = await supabaseClient.from("club_player_fields").select("id, label").eq("organization_id", orgId).order("created_at");
  if (error) { console.warn("Club data:", error.message); return null; }
  return data || [];
}

function pivotCardDetails(p, own) {
  const yesNo = (v) => (v === null || v === undefined ? "" : v ? _t("Yes") : _t("No"));
  const word = (v) => (v ? _t(String(v)) : "");
  return {
    id: "info", title: _t("Player details"),
    facts: [
      [_t("Number"), p.jersey_number], [_t("Birth year"), p.birth_year], [_t("Position"), word(p.category)], [_t("Gender"), word(p.gender)],
      [_t("License #"), p.license_number], [_t("Ready"), yesNo(p.has_license)], [_t("Active"), yesNo(p.active)], [_t("Cotisation"), yesNo(p.dues_paid)],
      ...(own || []).map((f) => [f.label, (p.extra || {})[f.id]]),
    ].filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => [k, String(v)]),
  };
}

async function pivotCardAttendance(p) {
  const part = { id: "att", title: _t("Attendance") };
  const rows = await pivotCardRead(supabaseClient.from("attendance").select("status, match_id, training_id, event_id").eq("player_id", p.id));
  if (!rows.length) return { ...part, notes: [_t("No attendance recorded for this player yet.")] };
  const by = { present: 0, late: 0, absent: 0, excused: 0, coach: 0, ot: 0 };
  rows.forEach((r) => { if (by[r.status] !== undefined) by[r.status]++; });
  const came = by.present + by.late, counted = came + by.absent + by.excused;
  part.tiles = [
    [counted ? Math.round((came / counted) * 100) + "%" : "—", _t("Attended (present or late)")],
    [by.present, _t("Present")], [by.late, _t("Late")], [by.absent, _t("Absent")], [by.excused, _t("Excused")],
  ];
  if (by.coach + by.ot) part.tiles.push([by.coach + by.ot, _t("Coach") + " / " + _t("OT||status letter: table official")]);
  [["training_id", _t("Trainings")], ["match_id", _t("Matches")], ["event_id", _t("Events")]].forEach(([key, label]) => {
    const mine = rows.filter((r) => r[key] && ["present", "late", "absent", "excused"].includes(r.status));
    const here = mine.filter((r) => r.status === "present" || r.status === "late").length;
    if (mine.length) part.tiles.push([Math.round((here / mine.length) * 100) + "%", `${label} · ${here}/${mine.length}`]);
  });
  return part;
}

// Averages follow the same rule as Statistics: matches played (with data, or marked Present) in which somebody
// has that statistic. The database stores 0 by default, so "nobody wrote it down" is a dash, not a zero.
async function pivotCardMatches(p) {
  const part = { id: "stats", title: _t("Matches") };
  const from = (t, cols) => supabaseClient.from(t).select(cols);
  const stats = await pivotCardRead(from("match_player_stats", "match_id, minutes, points, rebounds, assists, fouls, made_1, made_2, made_3, periods_played, periods_sub, started, custom_stats").eq("player_id", p.id));
  const attIds = (await pivotCardRead(from("attendance", "match_id, status").eq("player_id", p.id).in("status", ["present", "late"]))).map((a) => a.match_id).filter(Boolean);
  const ids = [...new Set(stats.map((r) => r.match_id).concat(attIds))];
  const matchesById = {};
  let allRows = [];   // every player of those matches, to know what was written down
  for (let i = 0; i < ids.length; i += 25) {
    const some = ids.slice(i, i + 25);
    (await pivotCardRead(from("matches", "id, date, opponent").in("id", some))).forEach((m) => { matchesById[m.id] = m; });
    allRows = allRows.concat(await pivotCardRead(from("match_player_stats", "match_id, player_id, started, minutes, periods_played, points, rebounds, assists, fouls, made_1, made_2, made_3, custom_stats").in("match_id", some)));
  }
  let teamQuery = from("matches", "id, date").eq("organization_id", currentOrgId).eq("season", p.season).eq("team", p.team);
  teamQuery = filterByGender(filterByCategory(teamQuery, p.team_category), p.team_gender);
  const today = pivotToday();
  const teamMatches = (await pivotCardRead(teamQuery)).filter((m) => String(m.date) <= today).length;
  const customDefs = await pivotCardRead(from("match_stat_fields", "key, label, position, enabled").eq("organization_id", currentOrgId).eq("enabled", true).order("position"));

  const measured = PPMeasured.measuredByMatch(allRows);
  const played = (r) => r.started || r.minutes != null || r.periods_played != null || r.periods_sub != null
    || PPMeasured.MATCH_FIELDS.some((f) => Number(r[f] || 0) !== 0)
    || Object.values(r.custom_stats || {}).some((v) => Number(v || 0) !== 0);
  const known = stats.filter((r) => matchesById[r.match_id]);
  const list = known.filter(played).sort((a, b) => String(matchesById[a.match_id].date).localeCompare(String(matchesById[b.match_id].date)));
  const present = new Set(attIds.filter((id) => matchesById[id]));
  const playedIds = new Set([...list.map((r) => r.match_id), ...present]);
  const calledOnly = known.filter((r) => !played(r) && !present.has(r.match_id)).length;
  const calledNote = calledOnly ? [_t(calledOnly === 1 ? "{n} match where the player was called up but has no recorded play isn't listed." : "{n} matches where the player was called up but has no recorded play aren't listed.", { n: calledOnly })] : [];
  if (!list.length) return { ...part, notes: [_t("No match stats saved for this player yet."), ...calledNote] };

  const numbers = (rows, key) => rows.filter((r) => r[key] != null).map((r) => Number(r[key]));
  const mean = (a) => (a.length ? a.reduce((x, v) => x + v, 0) / a.length : null);
  const show = (v) => (v === null ? "—" : Number.isInteger(v) ? String(v) : v.toFixed(1));
  part.tiles = [[teamMatches ? `${playedIds.size}/${teamMatches}` : playedIds.size, _t("Matches played")]];
  const team = allRows.filter((r) => r.started || r.minutes != null || r.periods_played != null);
  [["periods_played", _t("Periods per match (player / team avg)")], ["minutes", _t("Minutes per match (player / team avg)")]].forEach(([key, label]) => {
    const me = mean(numbers(list, key)), all = mean(numbers(team, key));
    if (me !== null) part.tiles.push([show(me) + (all !== null ? ` / ${show(all)}` : ""), label]);
  });
  const starts = list.filter((r) => r.started).length;
  if (starts) part.tiles.push([starts, _t("Started")]);

  const val = (r, f) => (f === "minutes" ? (r.minutes == null ? null : Number(r.minutes)) : PPMeasured.value(measured, r, f));
  const cols = [
    ["minutes", _t("MIN||player profile column")], ["points", _t("PTS||player profile column")], ["rebounds", _t("REB||player profile column")],
    ["assists", _t("AST||player profile column")], ["fouls", _t("PF||player profile column")], ["made_1", _t("1PM")], ["made_2", _t("2PM")], ["made_3", _t("3PM")],
    ...customDefs.map((d) => ["custom:" + d.key, d.label]),
  ].filter(([f]) => list.some((r) => val(r, f) !== null));
  const hasPeriods = list.some((r) => r.periods_played != null);
  if (!cols.length && !hasPeriods) return { ...part, notes: [_t("{n} match(es) played, no individual stats recorded yet.", { n: list.length }), ...calledNote] };
  const rowByMatch = {}; stats.forEach((r) => { rowByMatch[r.match_id] = r; });
  const average = (f) => {
    const vs = f === "minutes" || f === "periods_played" ? numbers(list, f)
      : [...playedIds].filter((id) => measured[id] && measured[id][f]).map((id) => (rowByMatch[id] && PPMeasured.value(measured, rowByMatch[id], f)) || 0);
    return vs.length ? mean(vs).toFixed(1) : "—";
  };
  part.tables = [{
    head: [_t("Match"), ...cols.map((c) => c[1]), ...(hasPeriods ? [_t("Per.||player profile column")] : [])],
    rows: list.map((r) => {
      const m = matchesById[r.match_id];
      return [`${formatDateDisplay(m.date)} · ${m.opponent || ""}`, ...cols.map(([f]) => show(val(r, f))), ...(hasPeriods ? [(r.periods_played ?? "—") + (r.periods_sub ? ` (${r.periods_sub})` : "")] : [])];
    }),
    foot: [_t("Average per match"), ...cols.map(([f]) => average(f)), ...(hasPeriods ? [average("periods_played")] : [])],
  }];
  const dash = list.some((r) => cols.some(([f]) => val(r, f) === null));
  part.notes = [...(dash ? [_t("A “—” means it wasn't recorded in that match and it doesn't count in the average.")] : []), ...calledNote];
  return part;
}

async function pivotCardAssessments(p) {
  const part = { id: "assess", title: _t("Assessments") };
  const list = (await pivotCardRead(supabaseClient.from("player_assessments").select("id, date, location, positive_points, negative_points, to_improve, ratings").eq("player_id", p.id)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const [last, prev] = list;
  if (!last) return { ...part, notes: [_t("No assessments yet for this player.")] };
  part.intro = _t("{n} assessment(s) · latest: {date}", { n: list.length, date: formatDateDisplay(last.date) });
  part.notes = [[_t("Positive points"), last.positive_points], [_t("Points to watch"), last.negative_points], [_t("To improve||assessment export column"), last.to_improve]]
    .filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  // average of what was rated (0 to 5) in each sector: the latest assessment next to the one before
  const average = (row, sector) => {
    const vs = Object.values((row && row.ratings && row.ratings[sector]) || {}).flatMap((g) => g || []).filter((v) => v !== null && v !== undefined && !isNaN(Number(v))).map(Number);
    return vs.length ? vs.reduce((a, v) => a + v, 0) / vs.length : null;
  };
  const rows = [["technique", "Technique"], ["intelligence", "Basketball IQ"], ["personnalite", "Personality"], ["comportement", "Behaviour"]].map(([key, label]) => {
    const now = average(last, key), before = average(prev, key), d = now === null || before === null ? null : now - before;
    return now === null ? null : [_t(label), now.toFixed(1), before === null ? "—" : before.toFixed(1), d === null ? "" : Math.abs(d) < 0.05 ? "=" : (d > 0 ? "+" : "") + d.toFixed(1)];
  }).filter(Boolean);
  if (rows.length) part.tables = [{ head: [_t("Development (0–5)"), _t("Latest"), _t("Previous"), _t("Change")], rows }];
  return part;
}

// ============================================================================
// 3. WINDOW
// Same heading as the PDFs: club, orange line and logo (the team's; if there is none, the club's). It opens at once
// and each part fills in when it arrives. Export stays off until every part has been read.
// ============================================================================
function pivotCardHtml(part) {
  const e = escapeHtml;
  return `<h3>${e(part.title)}</h3>`
    + (part.intro ? `<p class="pc-note">${e(part.intro)}</p>` : "")
    + (part.facts ? `<div class="pc-facts">${part.facts.map(([k, v]) => `<div><small>${e(k)}</small>${e(v)}</div>`).join("")}</div>` : "")
    + (part.tiles ? `<div class="pc-tiles">${part.tiles.map(([n, label]) => `<div class="pc-tile"><b>${e(n)}</b><span>${e(label)}</span></div>`).join("")}</div>` : "")
    + (part.tables || []).map((t) => {
      const row = (cells, tag) => `<tr>${cells.map((c) => `<${tag}>${e(c)}</${tag}>`).join("")}</tr>`;
      return `<div class="pc-table-wrap"><table class="pc-table"><thead>${row(t.head, "th")}</thead><tbody>${t.rows.map((r) => row(r, "td")).join("")}</tbody>${t.foot ? `<tfoot>${row(t.foot, "td")}</tfoot>` : ""}</table></div>`;
    }).join("")
    + (part.notes || []).map((n) => `<p class="pc-note">${e(n)}</p>`).join("");
}

async function pivotOpenPlayerCard(playerId, opts) {   // opts.at: "private" shows that part first
  if (document.getElementById("pc-overlay")) return;
  const before = document.activeElement;
  const ov = document.createElement("div");
  ov.className = "pc-overlay"; ov.id = "pc-overlay";
  ov.setAttribute("data-i18n-skip", "");   // every text here is already translated
  const e = escapeHtml, clubEl = document.getElementById("org-name-big");
  const club = (clubEl && clubEl.textContent.trim()) || "PlayPivot";
  ov.innerHTML = `<div class="pc-modal" role="dialog" aria-modal="true" aria-label="${e(_t("Player card"))}">
    <div class="pc-bar"><button type="button" class="cz-open" id="pc-customize">${PIVOT_CUSTOMIZE_ICON}<span>${e(_t("Customize"))}</span></button><label class="pc-include" id="pc-include" hidden><input type="checkbox"> ${e(_t("Personal data in the PDF"))}</label><button type="button" class="btn btn-secondary" id="pc-pdf" disabled>⬇ ${e(_t("Export PDF"))}</button><button type="button" class="btn btn-secondary" id="pc-close">${e(_t("Close"))}</button></div>
    <div class="pc-sheet">
      <div class="pc-head"><div><div class="pc-club">${e(club)}</div><div class="pc-sub" id="pc-sub">${e(_t("Player card"))}</div></div><img id="pc-logo" alt="" hidden></div>
      <h2 id="pc-name">${e(_t("Loading…"))}</h2>
      ${["info", "private", "att", "stats", "assess"].map((id) => `<section id="pc-${id}"></section>`).join("")}
    </div></div>`;
  document.body.appendChild(ov);
  const onKey = (ev) => { if (ev.key === "Escape") close(); };
  const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); if (before && before.isConnected && before.focus) before.focus({ preventScroll: true }); };
  document.addEventListener("keydown", onKey);
  ov.addEventListener("click", (ev) => { if (ev.target === ov) close(); });
  const el = (id) => ov.querySelector("#pc-" + id);
  el("close").addEventListener("click", close);
  el("close").focus({ preventScroll: true });
  el("customize").addEventListener("click", () => pivotCustomize("card"));

  let p = null, failed = null;
  try {
    const res = await supabaseClient.from("players").select("*").eq("organization_id", currentOrgId).eq("id", playerId).maybeSingle();
    p = res.data; failed = res.error;
  } catch (err) { failed = err; }
  if (failed || !p) { el("name").textContent = _t(failed ? "Couldn't load this player — check your connection and try again." : "This player is no longer on record."); return; }

  const teamText = p.team + (p.team_category || p.team_gender ? ` (${[p.team_category, p.team_gender && _t(p.team_gender)].filter(Boolean).join(", ")})` : "");
  const card = { club, name: `${p.first_name || ""} ${p.last_name || ""}`.trim(), number: p.jersey_number, subtitle: _t("Player card — {team} — {season}", { team: teamText, season: p.season || "" }), logo: null, parts: [] };
  el("sub").textContent = card.subtitle;
  el("name").textContent = (card.number ? `#${card.number} ` : "") + card.name;
  const logoReady = (async () => {
    card.logo = (await pivotClubLogo(currentOrgId, `teams/${encodeURIComponent(p.team)}.png`)) || (await pivotClubLogo(currentOrgId));
    if (card.logo) { el("logo").src = card.logo; el("logo").hidden = false; }
  })();

  const own = Object.keys(p.extra || {}).length ? await pivotClubPlayerFields(p.organization_id) : null;
  const steps = [["info", _t("Player details"), (x) => pivotCardDetails(x, own)], ["att", _t("Attendance"), pivotCardAttendance], ["stats", _t("Matches"), pivotCardMatches], ["assess", _t("Assessments"), pivotCardAssessments]];
  steps.forEach(([id, title]) => { el(id).innerHTML = pivotCardHtml({ title, notes: [_t("Loading…")] }); });
  const personal = pivotPrivateSection(el("private"), p, (data) => { el("include").hidden = !data; if (!data) el("include").querySelector("input").checked = false; }, () => {
    const info = pivotCardDetails(p, own), at = card.parts.findIndex((s) => s.id === "info");
    if (at >= 0) card.parts[at] = info;
    el("info").innerHTML = pivotCardHtml(info);
    document.dispatchEvent(new CustomEvent("pivot-player-changed", { detail: p.id }));   // a page that lists players can read them again
  });
  let complete = true;
  card.parts = await Promise.all(steps.map(async ([id, title, read]) => {
    let part;
    try { part = await read(p); }
    catch (err) { console.error("Player card:", id, err); complete = false; part = { id, title, notes: [_t("This part couldn't be loaded — close the card and try again.")] }; }
    el(id).innerHTML = pivotCardHtml(part);
    return part;
  }));
  await logoReady;
  if (opts && opts.at) el(opts.at).scrollIntoView({ block: "start" });
  if (!complete) return;   // a PDF with a hole in it would look like the whole truth
  el("pdf").disabled = false;
  el("pdf").addEventListener("click", async () => {
    el("pdf").disabled = true;
    // the PDF has what the window shows; personal data only if asked for this time
    const names = { att: "Attendance", stats: "Matches", assess: "Assessments" };
    const parts = card.parts.filter((s) => !names[s.id] || !pivotIsHidden("card", names[s.id]));
    const personalPart = !el("include").hidden && el("include").querySelector("input").checked ? pivotPrivatePart(personal.data) : null;
    if (personalPart) parts.splice(1, 0, personalPart);
    try { await pivotPlayerCardPdf({ ...card, parts, photo: personalPart && personal.data.photo }); }
    catch (err) { console.error("Player card PDF:", err); await pivotAlert(_t("The PDF couldn't be created — try again.")); }
    finally { el("pdf").disabled = false; }
  });
}

// ============================================================================
// 4. PDF
// A4 upright, with the shared heading and footer. A table that does not fit continues on the next page with its
// column titles.
// ============================================================================
async function pivotPlayerCardPdf(card) {
  if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon"))) return;
  const doc = new window.jspdf.jsPDF({ unit: "pt", format: "a4" });
  const { navy, accent, ink, muted, line } = PivotPdf.COLORS;
  const pageW = 595, pageH = 842, marginX = 36, W = pageW - marginX * 2, bottom = pageH - 44;
  const title = (card.number ? `#${card.number} ` : "") + card.name;
  await PivotPdf.prepare(doc, [card.club, card.subtitle, title, ...card.parts.flatMap((s) => [s.title, s.intro, ...(s.notes || []), ...(s.facts || []).flat(), ...(s.tiles || []).flat(), ...(s.tables || []).flatMap((t) => [t.head, ...t.rows, t.foot || []].flat())])]);
  const font = (style, size, color) => { doc.setFont("helvetica", style); doc.setFontSize(size); doc.setTextColor(...color); };
  const top = () => PivotPdf.header(doc, { club: card.club, subtitle: card.subtitle, logo: card.logo, pageW, marginX });
  let y = top() + 10;
  const room = (h) => { if (y + h > bottom) { doc.addPage(); y = top() + 6; return true; } return false; };
  const text = (s) => { font("normal", 9.5, ink); doc.splitTextToSize(String(s), W).forEach((l) => { room(13); font("normal", 9.5, ink); doc.text(l, marginX, y); y += 13; }); y += 3; };
  // boxes in a grid: small grey label and its value
  const grid = (items, perRow, boxH, big) => {
    const gap = 8, w = (W - gap * (perRow - 1)) / perRow;
    for (let i = 0; i < items.length; i += perRow) {
      room(boxH + gap);
      items.slice(i, i + perRow).forEach(([label, value], k) => {
        const x = marginX + k * (w + gap);
        doc.setDrawColor(...line); doc.setLineWidth(0.7); doc.roundedRect(x, y - 8, w, boxH, 4, 4, "S");
        font("bold", big, navy); doc.text(PivotPdf.fit(doc, value, w - 14), x + 7, y + 8);
        font("normal", 7, muted); doc.splitTextToSize(String(label), w - 14).slice(0, 2).forEach((l, n) => doc.text(l, x + 7, y + 18 + n * 8));
      });
      y += boxH + gap;
    }
  };
  const table = (t) => {
    const size = t.head.length > 11 ? 7 : 8.5, rowH = 16;
    font("bold", size, ink);
    const widths = PivotPdf.columnWidths(doc, t.head, [...t.rows, t.foot || []], W, 10);
    const right = widths.map((w, i) => marginX + widths.slice(0, i + 1).reduce((a, v) => a + v, 0));
    const row = (cells, style, color) => {
      font(style, size, color);
      cells.forEach((c, i) => (i ? doc.text(PivotPdf.fit(doc, c, widths[i] - 4), right[i] - 4, y, { align: "right" }) : doc.text(PivotPdf.fit(doc, c, widths[0] - 6), marginX + 2, y)));
      doc.setDrawColor(...line); doc.setLineWidth(0.5); doc.line(marginX, y + 5, pageW - marginX, y + 5);
      y += rowH;
    };
    room(rowH * 3);
    row(t.head, "bold", muted);
    t.rows.forEach((r) => { if (room(rowH)) row(t.head, "bold", muted); row(r, "normal", ink); });
    if (t.foot) { room(rowH); row(t.foot, "bold", ink); }
    y += 4;
  };

  if (card.photo) { doc.addImage(card.photo, "JPEG", marginX, y - 8, 76, 76); font("bold", 20, ink); doc.text(PivotPdf.fit(doc, title, W - 90), marginX + 90, y + 34); y += 92; }
  else { font("bold", 20, ink); doc.text(PivotPdf.fit(doc, title, W), marginX, y + 8); y += 34; }
  card.parts.forEach((s) => {
    room(70);
    font("bold", 11, accent); doc.text(s.title, marginX, y); y += 18;
    if (s.intro) text(s.intro);
    if (s.facts) grid(s.facts, 4, 34, 11);
    if (s.tiles) grid(s.tiles.map(([n, label]) => [label, n]), 4, 38, 13);
    if (s.tables) { y += 6; s.tables.forEach(table); }
    (s.notes || []).forEach(text);
    y += 12;
  });
  PivotPdf.finish(doc, { pageW, pageH, marginX, left: _t("Generated by PlayPivot on {date}", { date: formatDateDisplay(pivotToday()) }) });
  doc.save(`${card.name.replace(/[^\p{L}\p{N}]+/gu, "_")}_${_t("player_card||file name word")}.pdf`);
}
