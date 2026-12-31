/*
 * shared/customize/customize.js
 *
 * "Customize": each person hides the parts of a page, or the links of the side menu, that they do not use.
 * Hiding changes only what is seen: nothing is deleted, and what a hidden field holds is still saved.
 * The choice is kept in this browser (so the page opens right at once) and in the table user_layout, so it
 * follows the person to their other devices. Without that table it stays on this device and says so.
 *
 * To add a part: one line in PIVOT_PARTS with its name on screen and its CSS selector. Never offer what a page
 * cannot work without: choosing the team, saving, deleting, the main list or the first tab.
 * Loaded in the <head>, before the page is drawn. Needs routes.js; _t and supabaseClient are used later.
 *
 * Contents of this file (search for the title):
 *   1. What can be hidden
 *   2. Reading and applying the choice
 *   3. Saving, and other devices
 *   4. Window
 *   5. Buttons
 */

// ============================================================================
// 1. WHAT CAN BE HIDDEN
// Page → [name, selector]. "card" is the player card; "menu" is the side menu (its names are read from the menu).
// ============================================================================
const PIVOT_MENU = {
  team: ["roster.html", "attendance.html", "assessment.html", "season.html"],
  games: ["match.html", "stats.html"],
  training: ["exercises.html", "library.html", "training.html"],
  plays: ["play_design.html", "play_library.html"],
};
const PIVOT_MENU_SIMPLE = ["roster.html", "attendance.html", "match.html", "training.html"];
const PIVOT_PARTS = {
  "dashboard.html": [
    ["Up next", "#upnext-row > .panel-card:has(#upnext-list)"], ["To do", "#upnext-row > .panel-card:has(#todo-list)"], ["Heads up", "#alerts-card"], ["What's new", "#news-card"],
    ["Your stats at a glance", "#normal-view-only > .stats-row, #normal-view-only > .section-label"],
    ["Calendar", ".panel-card:has(#calendar-grid)"], ["Recent activity", ".panel-card:has(#recent-activity-content)"], ["Team org chart", ".panel-card:has(#dash-org-chart-details)"],
  ],
  "roster.html": [
    ["Copy players from another season", "#copy-season-btn"], ["Choose columns", ".columns-menu:has(#columns-btn)"], ["Export", ".menu-wrap:has(#export-btn)"], ["Import", ".menu-wrap:has(#import-btn)"],
  ],
  "attendance.html": [
    ["Add match / training / event", "#add-event-btn"], ["Choose columns", ".columns-menu:has(#columns-btn)"], ["Export", ".menu-wrap:has(#export-excel-btn)"], ["Import", ".menu-wrap:has(#import-btn)"],
    ["Filters and arrows above the table", "#att-viewbar"],
  ],
  "assessment.html": [
    ["Step by step", ".pv-steps, .pv-steps-foot"],
    ["“Tracking” tab", "#atab-track"], ["“Compare” tab", "#atab-cmp"], ["Fill in with AI", ".side-card:has(#ai-toggle-link), #ai-tracking-toggle-btn"], ["Heights", ".heights-row"],
    ["Sector averages, at a glance", "#form-area .sector-card:has(#chart-container)"], ["Comments", ".comments-card"], ["Export", ".menu-wrap:has(#excel-btn), .menu-wrap:has(#download-tracking-template-btn), #cmp-export-menu"], ["Import", ".menu-wrap:has(#import-tracking-btn)"],
  ],
  "season.html": [
    ["Season at a glance", ".team-bar-card:has(#sg-tiles)"], ["Objectives", "#obj-card"], ["Monthly plan", "#mx-card"], ["Main theme of each session", "#main-card"], ["Themes worked in the exercises", "#themes-card"],
    ["Session feedback", "#fb-card"], ["What to look at", "#tips-card"], ["Season report", "#report-card"],
  ],
  "match.html": [
    ["Step by step", ".pv-steps, .pv-steps-foot"],
    ["Official match: fill in from the sheet", "#match-kind"],
    ["Live counter", "#live-btn"], ["Periods grid", "#periods-grid-btn"], ["Choose columns", "#callup-columns-btn, #opponent-columns-btn"], ["Explanation of the letters", ".callup-legend"], ["Opponent stats", "#opponent-section"],
    ["Export", ".menu-wrap:has(#export-pdf-btn)"], ["Import and fill with AI", ".menu-wrap:has(#import-stats-btn)"],
  ],
  "stats.html": [
    ["“Analysis” tab", "#stab-bar .stab[data-tab=analysis]"], ["“Opponents” tab", "#stab-bar .stab[data-tab=opponents]"],
    ["Trends over the season", ".team-bar-card:has(#trend-chart-area)"], ["Player match by match", "#pmm-card"], ["Attendance", "#attendance-pct-card"], ["Playing time balance", "#playtime-card"], ["Leaders", ".team-bar-card:has(#leaders-heading)"],
    ["Compare players", ".team-bar-card:has(#an-compare-area)"], ["Where the points come from", ".team-bar-card:has(#an-points-area)"], ["Margins and close games", ".team-bar-card:has(#an-margin-area)"],
    ["Production per minute", ".team-bar-card:has(#an-rate-area)"], ["Team with and without each player", ".team-bar-card:has(#an-with-area)"], ["Choose columns", "#team-columns-btn, #player-columns-btn"], ["Export", ".menu-wrap:has(#export-xlsx-btn)"],
  ],
  "exercises.html": [
    ["Fill in with AI", "#ai-toggle-btn"], ["Start from existing exercise", "#start-from-toggle-btn"],
    ["Age", ".group-card:has(#age-group)"], ["Categories", ".group-card:has(#categories-group)"], ["Material", ".group-card:has(#material-group)"], ["Tags", ".field:has(> #ex-tags)"], ["Objectives", ".field:has(> #ex-objectives)"],
    ["Mini summary", ".field:has(> #ex-summary)"], ["Variants", ".field:has(> #ex-variants)"],
  ],
  "library.html": [
    ["Quick filters", "#quick-chips"], ["Sort by", "#sort-chips"], ["More filters", "#more-filters"], ["Language buttons", "#lang-chips"], ["Pick at random", "#random-btn"], ["Select multiple", "#select-mode-btn"],
    ["Notebooks", ".toolbar > div:has(#notebooks-picker-btn), #new-notebook-btn"],
  ],
  "training.html": [
    ["Step by step", ".pv-steps, .pv-steps-foot"],
    ["Export whole book (PDF)", "#export-book-btn, #export-book-btn + .hint"], ["Coaches", ".field:has(> #tr-coach1), .field:has(> #tr-coach2), .field:has(> #tr-coach3)"], ["Filters", ".team-bar-card:has(#notebook-filter)"],
    ["Add pause, match or free text", "#add-pause-btn, #add-match-btn, #add-freetext-btn"], ["Summary", ".side-card:has(#tr-cat-panel)"], ["Attendance", ".side-card:has(#attendance-body)"], ["Post-session feedback", ".side-card:has(#feedback-section)"],
    ["Duplicate session", "#duplicate-training-btn"], ["Court mode", "#court-mode-btn"], ["Export", ".menu-wrap:has(#export-menu-btn)"],
  ],
  "play_design.html": [
    ["Step by step", ".pv-steps, .pv-steps-foot"],
    ["Duplicate a saved play", "div:has(> #start-from-play-btn)"], ["Animate whole sequence", "#animate-btn, .field:has(> #anim-speed)"], ["Download animation (GIF)", "#download-gif-btn, #download-gif-combined-btn"], ["Download video (for mobile)", "#download-video-btn"], ["Note for this step", ".field:has(> #step-note)"], ["Export PDF", "#export-pdf-btn"],
  ],
  "play_library.html": [
    ["Team", ".field:has(> #team-filter)"], ["Category", ".field:has(> #playbook-filter)"], ["Language", ".field:has(> #language-filter)"], ["Source", ".field:has(> #source-filter)"], ["Pick at random", "#random-btn"],
  ],
  "compare.html": [
    ["“Matches” tab", "#stats-tab-bar [data-tab=matches]"], ["“Assessment” tab", "#stats-tab-bar [data-tab=assessment]"], ["Team overview", ".card:has(#team-overview-grid)"], ["Training attendance", ".card:has(#attendance-body)"], ["Team performance (matches)", "#matches-soon-card"],
    ["Sector averages", ".card:has(#sector-chart)"], ["Development over time", ".card:has(#development-trend-chart)"], ["One specific criterion", ".card:has(#criterion-select)"],
  ],
  card: [["Personal data", "#pc-private"], ["Attendance", "#pc-att"], ["Matches", "#pc-stats"], ["Assessments", "#pc-assess"]],
};

// ============================================================================
// 2. READING AND APPLYING THE CHOICE
// The choice is { owner, hidden: { page: [names] } }. One CSS rule per part: a browser that does not know a
// selector ignores that part only. A hidden tab that was open gives way to the first one.
// ============================================================================
const PIVOT_LAYOUT_KEY = "pivot_layout";
function pivotLayoutRead() {
  try { const l = JSON.parse(localStorage.getItem(PIVOT_LAYOUT_KEY)); if (l && l.hidden && typeof l.hidden === "object") return l; } catch (e) { /* damaged or blocked: nothing hidden */ }
  return { owner: null, hidden: {} };
}
let pivotLayout = pivotLayoutRead();
const pivotIsHidden = (page, name) => (Array.isArray(pivotLayout.hidden[page]) ? pivotLayout.hidden[page] : []).includes(name);
const pivotThisPage = () => location.pathname.split("/").pop();

function pivotLayoutApply() {
  const rules = ["card", pivotThisPage()].flatMap((page) => (PIVOT_PARTS[page] || []).filter(([name]) => pivotIsHidden(page, name)).map(([, sel]) => sel));
  Object.entries(PIVOT_MENU).forEach(([group, pages]) => {
    const off = pages.filter((p) => pivotIsHidden("menu", p));
    off.forEach((p) => rules.push(`#sidebar .sidebar-link[href$="/${p}"]`));
    if (off.length === pages.length) rules.push(`#sidebar .sidebar-group[data-group="${group}"]`);
  });
  let style = document.getElementById("pivot-layout-style");
  if (!style) { style = document.createElement("style"); style.id = "pivot-layout-style"; document.head.appendChild(style); }
  style.textContent = rules.map((sel) => `${sel} { display: none !important; }`).join("\n");
  document.querySelectorAll(".stab-bar, .tab-bar").forEach((bar) => {
    const tabs = [...bar.querySelectorAll("button")], open = tabs.find((b) => b.classList.contains("active"));
    if (open && getComputedStyle(open).display === "none") { const first = tabs.find((b) => getComputedStyle(b).display !== "none"); if (first) first.click(); }
  });
  document.dispatchEvent(new Event("pivot-layout"));   // for shared/navigation/steps.js
}
pivotLayoutApply();

// ============================================================================
// 3. SAVING, AND OTHER DEVICES
// The table is read once per visit. If another person logs in on this browser, the choice of the previous one goes.
// ============================================================================
function pivotLayoutKeep() { try { localStorage.setItem(PIVOT_LAYOUT_KEY, JSON.stringify(pivotLayout)); } catch (e) { /* private window: it lasts while the page is open */ } }

async function pivotLayoutUser() {
  if (typeof supabaseClient === "undefined") return null;
  const { data } = await supabaseClient.auth.getSession();
  return data && data.session ? data.session.user.id : null;
}

async function pivotLayoutLoad() {
  try {
    const uid = await pivotLayoutUser();
    if (!uid) return;
    if (pivotLayout.owner && pivotLayout.owner !== uid) { pivotLayout = { owner: uid, hidden: {} }; pivotLayoutKeep(); pivotLayoutApply(); }
    if (sessionStorage.getItem("pivot_layout_read") === uid) return;
    const { data, error } = await supabaseClient.from("user_layout").select("layout").eq("user_id", uid).maybeSingle();
    if (error) return;   // no table or no connection: what this browser remembers is used
    sessionStorage.setItem("pivot_layout_read", uid);
    if (data && data.layout && typeof data.layout === "object") { pivotLayout = { owner: uid, hidden: data.layout }; pivotLayoutKeep(); pivotLayoutApply(); }
  } catch (e) { console.warn("Layout:", e); }
}

// true = also kept in the account; false = only in this browser
async function pivotLayoutSave() {
  try {
    pivotLayout.owner = await pivotLayoutUser();
    pivotLayoutKeep();
    if (!pivotLayout.owner) return false;
    const { error } = await supabaseClient.from("user_layout").upsert({ user_id: pivotLayout.owner, layout: pivotLayout.hidden, updated_at: new Date().toISOString() });
    return !error;
  } catch (e) { pivotLayoutKeep(); return false; }
}

// Hides or shows one part from the page itself, without the window
function pivotLayoutSet(page, name, hide) {
  const now = new Set(pivotLayout.hidden[page] || []); if (hide) now.add(name); else now.delete(name);
  pivotLayout.hidden = { ...pivotLayout.hidden, [page]: [...now] };
  pivotLayoutKeep(); pivotLayoutApply(); return pivotLayoutSave();
}

// ============================================================================
// 4. WINDOW
// A list with one switch per part. Each change is seen and saved at once.
// ============================================================================
function pivotCustomize(page) {
  if (document.getElementById("cz-overlay")) return;
  const menu = page === "menu";
  const items = menu
    ? Object.values(PIVOT_MENU).flat().map((p) => { const a = document.querySelector(`#sidebar .sidebar-link[href$="/${p}"]`); return [p, a ? a.textContent.trim() : p]; })
    : (PIVOT_PARTS[page] || []).map(([name]) => [name, _t(name)]);
  const before = document.activeElement;
  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const ov = make("div", "cz-overlay"); ov.id = "cz-overlay"; ov.setAttribute("data-i18n-skip", "");
  const box = make("div", "cz-box"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
  const title = menu ? _t("Customize the menu") : page === "card" ? _t("Customize the player card") : _t("Customize this page");
  box.setAttribute("aria-label", title);
  const list = make("div", "cz-list"), state = make("p", "cz-state"), bar = make("div", "cz-bar");
  state.setAttribute("role", "status");
  box.append(make("h2", "", title), make("p", "cz-hint", _t("Switch off what you don't use. Nothing is deleted, only you see the change, and you can switch it back on whenever you like.")), bar, list, state);

  let turn = 0;
  const save = async () => {
    const mine = ++turn; pivotLayoutApply(); state.textContent = _t("Saving…");
    const everywhere = await pivotLayoutSave();
    if (mine === turn) state.textContent = everywhere ? _t("Saved in your account.") : _t("Saved on this device only.");
  };
  const setHidden = (names) => { pivotLayout.hidden = { ...pivotLayout.hidden, [page]: names }; if (!names.length) delete pivotLayout.hidden[page]; draw(); save(); };
  const draw = () => {
    list.replaceChildren(...items.map(([key, label]) => {
      const row = make("label", "cz-row"), sw = document.createElement("input");
      sw.type = "checkbox"; sw.checked = !pivotIsHidden(page, key); sw.dataset.part = key;
      sw.addEventListener("change", () => {
        const now = new Set(pivotLayout.hidden[page] || []); if (sw.checked) now.delete(key); else now.add(key);
        pivotLayout.hidden = { ...pivotLayout.hidden, [page]: [...now] }; save();
      });
      row.append(make("span", "", label), sw); return row;
    }));
  };
  const button = (text, cls, fn) => { const b = make("button", "btn " + cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };
  if (menu) { const b = button(_t("Simple menu"), "btn-secondary", () => setHidden(items.map(([k]) => k).filter((k) => !PIVOT_MENU_SIMPLE.includes(k)))); b.id = "cz-simple"; bar.append(b); }
  const all = button(_t("Show everything"), "btn-secondary", () => setHidden([])); all.id = "cz-all"; bar.append(all);
  const close = () => { ov.remove(); document.removeEventListener("keydown", onKey, true); if (before && before.isConnected) before.focus({ preventScroll: true }); };
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  const done = button(_t("Done"), "btn-primary", close); done.id = "cz-close"; box.append(done);
  document.addEventListener("keydown", onKey, true);
  ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
  draw(); ov.append(box); document.body.append(ov); done.focus({ preventScroll: true });
}

// ============================================================================
// 5. BUTTONS
// One next to the title of each page that has parts to hide, one at the bottom of the side menu.
// ============================================================================
const PIVOT_CUSTOMIZE_ICON = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>`;
function pivotCustomizeButton(page, id) {
  const b = document.createElement("button");
  b.type = "button"; b.id = id; b.className = "cz-open"; b.title = "Choose what you see here";
  b.innerHTML = `${PIVOT_CUSTOMIZE_ICON}<span>Customize</span>`;
  b.addEventListener("click", () => pivotCustomize(page));
  return b;
}
document.addEventListener("DOMContentLoaded", () => {
  const help = document.getElementById("help-btn"), page = pivotThisPage();
  if (help && PIVOT_PARTS[page]) help.after(pivotCustomizeButton(page, "customize-btn"));
  const menu = document.getElementById("sidebar-customize-btn");
  if (menu) menu.addEventListener("click", () => pivotCustomize("menu"));
});
window.addEventListener("load", () => { pivotLayoutApply(); pivotLayoutLoad(); });
