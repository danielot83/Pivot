/*
 * shared/core/page-common.js
 *
 * What every page needs: the connection to the database, small helpers, the message at the bottom,
 * and finding the user's club. Loaded just before the code of the page. The Log in page is the only
 * one with its own connection, because it must read the password link first.
 *
 * Contents of this file (search for the title):
 *   1. Connection
 *   2. Text, dates and team filters
 *   3. Message at the bottom
 *   4. The user's club
 *   5. Attendance of many sessions
 */

// ============================================================================
// 1. CONNECTION
// The key is the public one: what each person may see or change is decided by the database rules.
// ============================================================================
const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ============================================================================
// 2. TEXT, DATES AND TEAM FILTERS
// escapeHtml must wrap every text written by a person before it goes into innerHTML. In the filters,
// an empty category or gender means "none", not "any".
// ============================================================================
function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
// "column" is for queries through another table, for example "matches.team_category".
function filterByCategory(query, category, column = "team_category") {
  return category ? query.eq(column, category) : query.is(column, null);
}
function filterByGender(query, gender, column = "team_gender") {
  return gender ? query.eq(column, gender) : query.is(column, null);
}
// The database stores 2026-12-24; people read 24.12.2026.
function formatDateDisplay(iso) {
  if (!iso) return "";
  const parts = String(iso).split("-");
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${d}.${m}.${y}`;
}
// Compares words from an Excel or a pasted table: no capitals, no accents.
function normalizeHeader(h) {
  return String(h || "").toLowerCase().trim()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
// True if two words are equal or have one letter different, added or missing (typing mistakes).
function editDistanceAtMost1(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}
// Values of the ticked boxes inside an element.
function checkedValues(containerId) {
  return Array.from(document.querySelectorAll(`#${containerId} input:checked`)).map((cb) => cb.value);
}

// ============================================================================
// 3. MESSAGE AT THE BOTTOM
// Green for good news, red for errors. How it closes: section 4 of pivot-dialog.js. Match day, Settings
// and Log in have their own version.
// ============================================================================
function showMessage(text, type) {
  const el = document.getElementById("msg");
  el.textContent = (type === "error" ? "⚠ " : "✓ ") + text;
  el.className = "msg " + type;
}

// ============================================================================
// 4. THE USER'S CLUB
// Finds who is logged in, their clubs and the active one, and fills in the menu and the logo.
// Always returns an object; orgId is null when the user has no club.
// ============================================================================
async function pivotLoadMyClub(orgNameEl, orgLogoEl) {
  const { data: userData } = await supabaseClient.auth.getUser();
  const me = { userId: userData.user.id, isPlatformController: false, canValidateAssociations: false, orgIds: new Set(), orgId: null, role: null, chosen: null };
  const { data: prof } = await supabaseClient.from("profiles").select("full_name, is_platform_controller, is_association_validator").eq("id", me.userId).maybeSingle();
  me.isPlatformController = !!(prof && prof.is_platform_controller);
  me.canValidateAssociations = me.isPlatformController || !!(prof && prof.is_association_validator);
  pivotUpdateSidebarUser((prof && prof.full_name) || userData.user.email, me.isPlatformController ? "Platform admin" : null);
  const { data, error } = await supabaseClient
    .from("memberships").select("organization_id, role, status, team_season, team_name, organizations(name, is_active)").eq("status", "active").eq("user_id", me.userId);
  me.orgIds = new Set((data || []).map((m) => m.organization_id));
  if ((error || !data || data.length === 0) && !me.isPlatformController) {
    showMessage("You're not an active member of any club yet.", "error");
    return me;
  }
  const opts = { isPlatformController: me.isPlatformController, supabaseClient };
  const chosen = await pivotResolveActiveOrg(data, opts);
  if (!chosen) { showMessage("You're not an active member of any club yet.", "error"); await pivotRenderOrgSwitcher("org-switcher", data, null, opts); return me; }
  await pivotRenderOrgSwitcher("org-switcher", data, chosen.organization_id, opts);
  me.orgId = chosen.organization_id; me.role = chosen.role; me.chosen = chosen;
  if (!me.isPlatformController) pivotUpdateSidebarUser(null, me.role === "admin" ? "Club admin" : "Coach");
  orgNameEl.textContent = (chosen.organizations && chosen.organizations.name) || "";
  orgLogoEl.onload = () => { orgLogoEl.style.display = "inline-block"; };
  orgLogoEl.onerror = () => { orgLogoEl.style.display = "none"; };
  orgLogoEl.src = `${SUPABASE_URL}/storage/v1/object/public/logos/${me.orgId}/logo.png?t=${Date.now()}`;
  if (typeof pivotCourtTeam === "function") pivotCourtTeam({ orgId: me.orgId, club: orgNameEl.textContent });   // logo and name on the court
  return me;
}

// ============================================================================
// 5. ATTENDANCE OF MANY SESSIONS
// Asks in small groups, because one long request fails and a reply never has more than 1000 rows.
// If a part cannot be loaded it says so: the numbers on the page would be incomplete.
// ============================================================================
async function fetchAttendanceChunked(column, ids) {
  const out = [], CHUNK = 40, PAGE = 1000;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const slice = ids.slice(i, i + CHUNK);
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabaseClient.from("attendance").select("*").in(column, slice).order("id").range(from, from + PAGE - 1);
      if (error) { showMessage("Couldn't load part of the attendance: " + (error.message || "try again."), "error"); break; }
      out.push(...(data || []));
      if (!data || data.length < PAGE) break;
    }
  }
  return out;
}
