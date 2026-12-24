/*
 * modules/settings/settings.js
 *
 * Settings: club logo, members and their roles, organisation chart, export language and PDF sections,
 * what is shared with whom, club associations, and account deletion. Only a club admin can change club
 * settings; a coach sees them locked.
 *
 * Contents of this file (search for the title):
 *   1. Connection and state
 *   2. Club and logo
 *   3. Association validators (platform admin only)
 *   4. Locks for non-admins
 *   5. Export options
 *   6. Sharing
 *   7. Club associations
 *   8. Members
 *   9. Organisation chart
 *  10. Changing a member
 *  11. Preparing and saving the logo
 *  12. Log out and delete account
 *  13. Page start and tabs
 */

  // ============================================================================
  // 1. CONNECTION AND STATE
  // Database connection, shortcuts to the page elements, and the user's club and role.
  // ============================================================================
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  function escapeHtml(str) { return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  const els = {
    orgName: document.getElementById("org-name-big"),
    logoutBtn: document.getElementById("logout-btn"),
    msg: document.getElementById("msg"),
    logoPreview: document.getElementById("logo-preview"),
    logoInput: document.getElementById("logo-input"),
    logoSaveBtn: document.getElementById("logo-save-btn"),
  };

  let currentOrgId = null;
  let currentUserId = null;
  let myRole = null;
  let myTeamSeason = null;
  let myTeamName = null;
  let canManage = false;
  let isPlatformController = false;
  let pendingBlob = null;

  function showMessage(text, type) { els.msg.textContent = (type === "error" ? "⚠ " : "✓ ") + _t(text); els.msg.className = "msg " + type; }

  // ============================================================================
  // 2. CLUB AND LOGO
  // Finds the club, shows its logo and decides which sections this user may change.
  // ============================================================================

  function logoUrl(orgId) {
    return `${SUPABASE_URL}/storage/v1/object/public/logos/${orgId}/logo.png`;
  }

  async function loadOrgAndLogo() {
    const { data: userData } = await supabaseClient.auth.getUser();
    const { data: profRow } = await supabaseClient.from("profiles").select("full_name, is_platform_controller").eq("id", userData.user.id).maybeSingle();
    isPlatformController = !!(profRow && profRow.is_platform_controller);
    pivotUpdateSidebarUser((profRow && profRow.full_name) || userData.user.email, isPlatformController ? "Platform admin" : null);

    // Dani, 2026-09-30 ("en settings sobresale lo de members" / "aparecen en
    // otros clubes" / "es un problema de seguridad"): faltaba
    // .eq("user_id", ...) aquí -- la policy de SELECT de `memberships` deja
    // ver TODAS las filas de la tabla a un platform controller (para poder
    // gestionar cuentas/clubes desde Admin general), no solo las suyas. Sin
    // este filtro, este selector de club recibía la fila de CUALQUIER club
    // de la plataforma entera y las trataba todas como "mis clubes" -- así
    // es como "Pinches Carnales" (un club del que Dani NO es miembro, según
    // confirma "Delete my account & data" más abajo en esta misma página,
    // que SÍ llevaba este filtro desde siempre) podía aparecer seleccionado
    // como club activo. Mismo filtro que ya tenían attendance.html,
    // match.html, play_design.html y roster.html -- aquí faltaba.
    const { data, error } = await supabaseClient
      .from("memberships")
      .select("organization_id, role, status, team_season, team_name, organizations(name, is_active)")
      .eq("status", "active")
      .eq("user_id", userData.user.id);
    if ((error || !data || data.length === 0) && !isPlatformController) {
      showMessage("You're not an active member of any club yet.", "error");
      return;
    }
    const chosen = await pivotResolveActiveOrg(data, { isPlatformController, supabaseClient });
    if (!chosen) {
      showMessage("You're not an active member of any club yet.", "error");
      await pivotRenderOrgSwitcher("org-switcher", data, null, { isPlatformController, supabaseClient });
      return;
    }
    await pivotRenderOrgSwitcher("org-switcher", data, chosen.organization_id, { isPlatformController, supabaseClient });
    currentOrgId = chosen.organization_id;
    myRole = chosen.role || "admin";
    if (!isPlatformController) pivotUpdateSidebarUser(null, myRole === "admin" ? "Club admin" : "Coach");
    myTeamSeason = chosen.team_season || null;
    myTeamName = chosen.team_name || null;
    els.orgName.textContent = (chosen.organizations && chosen.organizations.name) || "";

    canManage = myRole === "admin" || isPlatformController;

    // même logo dans la barre de navigation que sur les autres pages
    const navLogo = document.getElementById("org-logo-big");
    navLogo.onload = () => { navLogo.style.display = "inline-block"; };
    navLogo.onerror = () => { navLogo.style.display = "none"; };
    navLogo.src = logoUrl(currentOrgId) + `?t=${Date.now()}`;

    // essaie d'afficher le logo actuel -- s'il n'existe pas encore, l'image
    // ne charge pas et on garde juste le texte "No logo yet"
    const img = new Image();
    img.onload = () => { els.logoPreview.innerHTML = ""; els.logoPreview.appendChild(img); };
    img.onerror = () => {};
    img.src = logoUrl(currentOrgId) + `?t=${Date.now()}`;

    // Tout le monde voit toutes les cartes, même sans pouvoir agir dessus
    // -- seul le VERROUILLAGE des contrôles change selon le rôle. Ainsi
    // un assistant voit ce qui existe et ce qu'il faudrait pour y avoir
    // accès, au lieu que la page disparaisse purement et simplement.
    document.getElementById("logo-card").style.display = "block";
    document.getElementById("members-card").style.display = "block";
    document.querySelectorAll(".sharing-bulk-card").forEach((card) => (card.style.display = "block"));
    document.getElementById("associations-card").style.display = "block";
    document.getElementById("org-chart-card").style.display = "block";
    document.getElementById("export-language-card").style.display = "block";
    document.getElementById("pdf-sections-card").style.display = "block";
    // "Legal architecture" es el documento de protección de datos -- a
    // petición de Dani, ya no es solo para el platform admin: cualquiera
    // en el club puede abrirlo (por eso está aquí, no dentro del bloque
    // "if (isPlatformController)" de abajo). "Association validators" sí
    // se queda solo para el platform admin -- es un poder que se otorga a
    // mano, no algo que un club deba ver u operar.
    document.getElementById("legal-architecture-card").style.display = "block";
    applyRoleLocks();
    await loadSharingStatus();
    await loadMembers();
    await loadAssociations();
    initOrgChart();
    await loadExportLanguage();
    await loadPdfSections();
    applyRoleLocks(); // otra vez: la lista de miembros y las asociaciones se dibujan después del primer bloqueo
    if (isPlatformController) {
      document.getElementById("validators-card").style.display = "block";
      await loadValidatorsSection();
    }
  }

  // ============================================================================
  // 3. ASSOCIATION VALIDATORS (PLATFORM ADMIN ONLY)
  // Names the people who may approve club associations. Nobody else sees this card.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Nommer/retirer un validateur d'associations -- visible UNIQUEMENT
  // pour toi (is_platform_controller), jamais pour un validateur
  // lui-même, ni pour personne d'autre. C'est volontaire : ce pouvoir se
  // donne à la main, il ne doit jamais pouvoir se donner tout seul ni se
  // propager sans que tu le décides.
  // -----------------------------------------------------------------------
  async function loadValidatorsSection() {
    const { data, error } = await supabaseClient
      .from("profiles").select("id, full_name, email").eq("is_association_validator", true);
    if (error) { console.error("loadValidatorsSection error:", error); return; }
    const list = document.getElementById("validators-list");
    if (!data || data.length === 0) { list.innerHTML = '<p class="hint" style="margin:0;">Nobody else yet — just you.</p>'; return; }
    list.innerHTML = data.map((p) => `
      <div style="display:flex; align-items:center; justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--line);">
        <span data-i18n-skip>${escapeHtml(p.full_name || p.email)}</span>
        <button class="btn btn-secondary remove-validator-btn" data-id="${p.id}" style="padding:4px 10px; font-size:12px;">Remove</button>
      </div>`).join("");
    list.querySelectorAll(".remove-validator-btn").forEach((btn) => btn.addEventListener("click", () => setValidator(btn.dataset.id, false)));
  }

  async function setValidator(userId, value) {
    const { error } = await supabaseClient.from("profiles").update({ is_association_validator: value }).eq("id", userId);
    if (error) { showMessage(error.message, "error"); return; }
    showMessage(value ? "They can now approve association requests." : "That person is no longer a validator.", "success");
    await loadValidatorsSection();
  }

  document.getElementById("add-validator-btn").addEventListener("click", async () => {
    const email = document.getElementById("validator-email-input").value.trim();
    if (!email) return;
    const { data, error } = await supabaseClient.from("profiles").select("id").eq("email", email).maybeSingle();
    if (error || !data) { showMessage("No PlayPivot account found with that email.", "error"); return; }
    document.getElementById("validator-email-input").value = "";
    await setValidator(data.id, true);
  });

  // ============================================================================
  // 4. LOCKS FOR NON-ADMINS
  // A coach sees every section but cannot change the club ones; each lock explains why.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Verrouille les contrôles réservés à l'admin du club (ou au platform
  // admin) -- sans cacher les cartes elles-mêmes. Un coach/assistant/
  // viewer voit exactement ce qui existe, juste grisé, avec un petit mot
  // expliquant ce qu'il faudrait pour le débloquer.
  // -----------------------------------------------------------------------
  function applyRoleLocks() {
    if (canManage) return; // rien à verrouiller, admin/platform admin peut tout faire ici
    document.querySelectorAll(
      "#logo-card input, #logo-card button, " +
      "#members-card select, #members-card button, " +
      ".sharing-bulk-card select, .sharing-bulk-card button, " +
      "#associations-card input, #associations-card button, " +
      "#export-language-card select, " +
      "#pdf-sections-card input"
    ).forEach((el) => { el.disabled = true; });

    document.querySelectorAll(".card").forEach((card) => {
      if (card.querySelector(".role-lock-note")) return;
      const note = document.createElement("p");
      note.className = "role-lock-note";
      note.style.cssText = "font-size:12.5px; color:var(--accent-deep); background:var(--accent-tint); border-radius:6px; padding:8px 10px; margin-top:10px;";
      note.textContent = _t("🔒 Only your club's admin can change this — you're currently \"{role}\".", { role: _t(myRole) });
      card.appendChild(note);
    });
  }

  // ============================================================================
  // 5. EXPORT OPTIONS
  // Default language of new exercises and which sections an exercise PDF contains.
  // ============================================================================

  async function loadExportLanguage() {
    const { data, error } = await supabaseClient.from("organizations").select("export_language").eq("id", currentOrgId).single();
    if (error) { console.error("loadExportLanguage error:", error); return; }
    document.getElementById("export-language-select").value = data.export_language || "en";
  }

  document.getElementById("export-language-select").addEventListener("change", async (e) => {
    const { error } = await supabaseClient.from("organizations").update({ export_language: e.target.value }).eq("id", currentOrgId);
    if (error) { showMessage(error.message, "error"); return; }
    showMessage("Default exercise language updated.", "success");
  });

  const PDF_SECTION_KEYS = ["age", "categories", "material", "objectives", "difficulty"];

  async function loadPdfSections() {
    const { data, error } = await supabaseClient.from("organizations").select("pdf_sections").eq("id", currentOrgId).single();
    if (error) { console.error("loadPdfSections error:", error); return; }
    const sections = data.pdf_sections || {};
    PDF_SECTION_KEYS.forEach((key) => {
      document.getElementById("pdf-section-" + key).checked = sections[key] !== false;
    });
  }

  PDF_SECTION_KEYS.forEach((key) => {
    document.getElementById("pdf-section-" + key).addEventListener("change", async () => {
      const sections = {};
      PDF_SECTION_KEYS.forEach((k) => (sections[k] = document.getElementById("pdf-section-" + k).checked));
      const { error } = await supabaseClient.from("organizations").update({ pdf_sections: sections }).eq("id", currentOrgId);
      if (error) { showMessage(error.message, "error"); return; }
      showMessage("Updated — new exercise PDFs will use this.", "success");
    });
  });

  // ============================================================================
  // 6. SHARING
  // Shows how much is shared and changes the sharing level of all exercises, plays or notebooks at
  // once.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Membres actifs du club : changer un rôle, ou retirer quelqu'un.
  // Le "on ne retire jamais le dernier admin" est déjà garanti côté base
  // de données (un trigger) -- ici on se contente d'afficher clairement
  // l'erreur qu'elle renvoie si quelqu'un essaie quand même.
  // -----------------------------------------------------------------------
  // -----------------------------------------------------------------------
  // Partage en masse de tous les exercices du club -- pratique plutôt que
  // de cocher "share" un par un dans le créateur d'exercices.
  // -----------------------------------------------------------------------
  const VISIBILITY_LABELS = { private: "Only me", team: "Whole club", association: "Club association", community: "PlayPivot Community" };

  // Frases completas por tabla (en vez de pegar el nombre de la tabla en medio de una frase) para que
  // cada idioma pueda concordar género y número. El texto en inglés es idéntico al de antes.
  const BULK_MSGS = {
    exercises: ['Set ALL of your exercises to "{vis}"?', 'All exercises set to "{vis}".'],
    plays: ['Set ALL of your plays to "{vis}"?', 'All plays set to "{vis}".'],
    matches: ['Set ALL of your matches to "{vis}"?', 'All matches set to "{vis}".'],
    trainings: ['Set ALL of your trainings to "{vis}"?', 'All trainings set to "{vis}".'],
    player_assessments: ['Set ALL of your player assessments to "{vis}"?', 'All player assessments set to "{vis}".'],
  };

  async function loadSharingStatus() {
    for (const card of document.querySelectorAll(".sharing-bulk-card")) {
      const table = card.dataset.table;
      const { data, error } = await supabaseClient.from(table).select("id, visibility").eq("organization_id", currentOrgId);
      if (error) { console.error(`loadSharingStatus(${table}) error:`, error); continue; }
      const total = (data || []).length;
      const counts = { private: 0, team: 0, association: 0, community: 0 };
      (data || []).forEach((row) => { counts[row.visibility || "team"] = (counts[row.visibility || "team"] || 0) + 1; });
      const statusEl = card.querySelector(".sharing-status");
      statusEl.textContent = total === 0
        ? _t("Nothing here yet.")
        : Object.keys(counts).filter((k) => counts[k] > 0).map((k) => `${counts[k]} ${_t(VISIBILITY_LABELS[k])}`).join(" · ") + " " + _t("({n} total)", { n: total });
    }
  }

  document.querySelectorAll(".sharing-bulk-card .apply-bulk-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const card = btn.closest(".sharing-bulk-card");
      const table = card.dataset.table;
      const value = card.querySelector(".bulk-visibility-select").value;
      const bulk = BULK_MSGS[table];
      if (!await pivotConfirm(_t(bulk[0], { vis: _t(VISIBILITY_LABELS[value]) }))) return;
      const { error } = await supabaseClient.from(table).update({ visibility: value }).eq("organization_id", currentOrgId);
      if (error) { showMessage(error.message, "error"); return; }
      showMessage(_t(bulk[1], { vis: _t(VISIBILITY_LABELS[value]) }), "success");
      await loadSharingStatus();
    });
  });

  // ============================================================================
  // 7. CLUB ASSOCIATIONS
  // Asks to create an association or to join an existing one. A validator has to approve it.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Association de clubes (cercle "communauté") -- proposer une nouvelle
  // association, ou rejoindre une association déjà existante en tapant le
  // même nom. Tant que le contrôleur de la plateforme n'a pas validé, ça
  // reste "pending" et ne donne aucun accès réel à personne.
  // -----------------------------------------------------------------------
  async function loadAssociations() {
    const { data, error } = await supabaseClient
      .from("club_association_members")
      .select("status, club_associations(id, name, status)")
      .eq("organization_id", currentOrgId);
    if (error) { console.error("loadAssociations error:", error); return; }
    const list = document.getElementById("associations-list");
    if (!data || data.length === 0) { list.innerHTML = '<p class="hint" style="margin:0;">Your club isn\'t part of any association yet.</p>'; return; }
    list.innerHTML = data.map((row) => {
      const a = row.club_associations;
      const label = row.status === "pending" ? "⏳ Pending approval" : row.status === "approved" ? "✅ Member" : "❌ Rejected";
      return `<div style="padding:8px 0; border-bottom:1px solid var(--line);"><strong data-i18n-skip>${escapeHtml(a ? a.name : "—")}</strong> — ${_t(label)}</div>`;
    }).join("");
  }

  document.getElementById("request-association-btn").addEventListener("click", async () => {
    const name = document.getElementById("assoc-name-input").value.trim();
    if (!name) { showMessage("Give the association a name first.", "error"); return; }
    const message = document.getElementById("assoc-message-input").value.trim() || null;
    const { data: userData } = await supabaseClient.auth.getUser();
    const userId = userData && userData.user && userData.user.id;
    try {
      // Une association du même nom existe-t-elle déjà ? Si oui, on
      // demande à la rejoindre plutôt que d'en créer une deuxième avec
      // le même nom.
      let { data: existing } = await supabaseClient.from("club_associations").select("id").eq("name", name).limit(1);
      let associationId;
      if (existing && existing.length > 0) {
        associationId = existing[0].id;
      } else {
        const { data: created, error: createErr } = await supabaseClient
          .from("club_associations").insert({ name, requested_by: userId }).select("id").single();
        if (createErr) throw createErr;
        associationId = created.id;
      }
      const { error: joinErr } = await supabaseClient
        .from("club_association_members")
        .insert({ association_id: associationId, organization_id: currentOrgId, requested_by: userId, message });
      if (joinErr) throw joinErr;
      showMessage("Request sent — waiting for the PlayPivot controller to approve it.", "success");
      document.getElementById("assoc-name-input").value = "";
      document.getElementById("assoc-message-input").value = "";
      await loadAssociations();
    } catch (err) {
      showMessage(err.message || "Couldn't send that request.", "error");
    }
  });

  // ============================================================================
  // 8. MEMBERS
  // Lists the people of the club with role, team and status, and draws the controls of each row.
  // ============================================================================

  async function loadMembers() {
    const list = document.getElementById("members-list");
    list.innerHTML = "";
    const scopeNotice = document.getElementById("members-scope-notice");
    if (scopeNotice) {
      scopeNotice.textContent = myTeamSeason
        ? _t("You're scoped to {team} — {season}, so you only see and manage members scoped to that same team.", { team: myTeamName, season: myTeamSeason })
        : "";
      scopeNotice.style.display = myTeamSeason ? "block" : "none";
    }
    const { data, error } = await supabaseClient
      .from("memberships")
      // Dani 2026-09-17 (limpieza rol player/assistant/viewer, retirado de la base de datos desde step55): linked_player_id ya no se lee, era solo para el "linked player" del rol player.
      .select("id, role, status, user_id, team_season, team_name, team_category, team_gender, profiles(full_name)")
      .eq("organization_id", currentOrgId)
      .in("status", ["active", "blocked"])
      .order("status");
    if (error) { console.error("loadMembers error:", error); return; }

    // Dani, test funcional ronda 30 (hallazgo ALTO nº2): esta lista traía
    // TODAS las membresías del club, sin aplicar el filtro que la
    // tarjeta de arriba ya prometía ("only see and manage members scoped
    // to that same team") -- a diferencia de "Team org chart" (más abajo
    // en esta misma página), que sí lo aplica. La base de datos protege
    // de verdad la ESCRITURA (can_manage_membership_row, step54) así que
    // esto no era una fuga de datos de por sí, pero mostraba gente que
    // un admin acotado a un equipo no debía ni ver aquí -- mismo filtro
    // que loadOrgChart(), palabra por palabra.
    const scopedData = (data || []).filter((m) =>
      !myTeamSeason || !m.team_season || (m.team_season === myTeamSeason && m.team_name === myTeamName)
    );

    const { data: playersData } = await supabaseClient
      .from("players").select("id, first_name, last_name, season, team, team_category, team_gender").eq("organization_id", currentOrgId).order("last_name");

    // Mêmes saison+équipe que dans le roster, pour "scoper" une adhésion
    // à UNE équipe précise au lieu de tout le club -- fusion players +
    // teams (le registre), comme ailleurs, pour avoir aussi les équipes
    // qui n'ont pas encore de joueur.
    //
    // Dani 2026-09-29 (step85, captura de "Team org chart" mostrando el
    // nombre del club en vez de U8/U10): esto deduplicaba SOLO por
    // season+team -- si dos equipos comparten el mismo "team" (nombre) y
    // solo se distinguen por categoría/género, este desplegable los
    // mezclaba en una única opción, y no había forma de acotar a alguien
    // a "solo U8" -- se guardaba team_name pero category/gender se
    // perdían sin más (memberships no los tenía). Ahora la clave/opción
    // incluye categoría y género, igual que team-tree.js en el resto de
    // la app.
    const { data: teamsData } = await supabaseClient.from("teams").select("season, team, team_category, team_gender").eq("organization_id", currentOrgId);
    const teamKeys = new Set();
    const teamOptions = [];
    [...(playersData || []), ...(teamsData || [])].forEach((r) => {
      const key = `${r.season}|${r.team}|${r.team_category || ""}|${r.team_gender || ""}`;
      if (!teamKeys.has(key)) { teamKeys.add(key); teamOptions.push({ season: r.season, team: r.team, team_category: r.team_category || "", team_gender: r.team_gender || "" }); }
    });

    scopedData.forEach((m) => {
      const row = document.createElement("div");
      row.className = "member-row";

      const info = document.createElement("div");
      info.className = "member-info";
      const name = document.createElement("strong");
      name.setAttribute("data-i18n-skip", "");
      name.textContent = ((m.profiles && m.profiles.full_name) || _t("Someone")) + (m.status === "blocked" ? " — " + _t("blocked||member status") : "");
      info.appendChild(name);

      const actions = document.createElement("div");
      actions.className = "member-actions";
      const roleSelect = document.createElement("select");
      // Dani 2026-09-17 (limpieza rol player/assistant/viewer, retirado de la base de datos desde step55): solo quedan admin y coach, la BD ya no acepta los otros tres.
      ["admin", "coach"].forEach((r) => {
        const opt = document.createElement("option");
        opt.value = r; opt.textContent = _t(r);
        if (r === m.role) opt.selected = true;
        roleSelect.appendChild(opt);
      });
      roleSelect.disabled = m.status === "blocked";
      roleSelect.addEventListener("change", () => { changeRole(m.id, roleSelect.value, row); });

      // Dani 2026-09-17 (limpieza rol player/assistant/viewer, retirado de la base de datos desde step55): el dropdown "linked player" (linkedSelect/linkPlayer/orgPlayersForLinking) solo existía para el rol "player", que ya no puede asignarse -- feature entera eliminada.

      // Acotar esta membresía a UN equipo concreto (ej. "DEL U8"), no
      // todo el club -- opcional. En blanco = ve todo el club, como
      // siempre. Para un jugador vinculado arriba, el equipo se deduce
      // solo de su ficha, no hace falta tocar esto también.
      // Dani 2026-09-29 (step85): el valor de cada opción ahora lleva 4
      // partes (season|team|category|gender), no 2 -- así el desplegable
      // distingue "U8" de "U10" aunque ambos compartan el mismo "team".
      // scopeValueOf/scopeCurrentValue son la misma codificación de un
      // lado (opciones) y del otro (membresía actual), para que "selected"
      // y el valor tras cancelar "+ Create new team…" siempre coincidan.
      const scopeValueOf = (t) => `${t.season}|${t.team}|${t.team_category || ""}|${t.team_gender || ""}`;
      const scopeCurrentValue = m.team_season ? `${m.team_season}|${m.team_name}|${m.team_category || ""}|${m.team_gender || ""}` : "";
      const scopeSelect = document.createElement("select");
      scopeSelect.title = _t("Scope this person to one team only (optional)");
      scopeSelect.disabled = m.status === "blocked";
      scopeSelect.innerHTML = `<option value="">${escapeHtml(_t("Whole club"))}</option>` +
        teamOptions.map((t) => {
          const catGender = [t.team_category, t.team_gender ? _t(t.team_gender) : ""].filter(Boolean).join(" ");
          const label = catGender ? `${t.team} · ${catGender}` : t.team;
          return `<option value="${escapeHtml(scopeValueOf(t))}" ${scopeValueOf(t) === scopeCurrentValue ? "selected" : ""}>${escapeHtml(_t("{team} — {season} only", { team: label, season: t.season }))}</option>`;
        }).join("") +
        `<option value="__new__">${escapeHtml(_t("+ Create new team…"))}</option>`;
      scopeSelect.addEventListener("change", async () => {
        if (scopeSelect.value === "__new__") {
          const created = await promptNewTeam(supabaseClient, currentOrgId);
          if (!created) { scopeSelect.value = scopeCurrentValue; return; }
          teamOptions.push(created);
          await setTeamScope(m.id, created.season, created.team, created.team_category, created.team_gender);
          await loadMembers();
          return;
        }
        if (!scopeSelect.value) { setTeamScope(m.id, null, null, null, null); return; }
        const [season, team, category, gender] = scopeSelect.value.split("|");
        setTeamScope(m.id, season, team, category || null, gender || null);
      });

      const statusBtn = document.createElement("button");
      statusBtn.textContent = _t(m.status === "blocked" ? "Reactivate" : "Block");
      statusBtn.addEventListener("click", () => changeStatus(m.id, m.status === "blocked" ? "active" : "blocked", row));

      const removeBtn = document.createElement("button");
      removeBtn.textContent = _t("Remove");
      removeBtn.addEventListener("click", () => removeMember(m.id, row));

      actions.appendChild(roleSelect);
      actions.appendChild(scopeSelect);
      actions.appendChild(statusBtn);
      actions.appendChild(removeBtn);
      row.appendChild(info);
      row.appendChild(actions);
      list.appendChild(row);
    });
  }

  // ============================================================================
  // 9. ORGANISATION CHART
  // Draws who runs the club and each team. Loaded only when the card is opened.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Organigrama del equipo (Nico, coach, vía Dani, 2026-09-16): quién
  // dirige el equipo y con qué rol -- de solo lectura (para cambiar algo,
  // se usa "Members" arriba, que sí puede editar), visible para
  // CUALQUIERA del club (no solo el admin), y colapsado por defecto
  // (<details>) para no generar ruido visual -- justo lo que pidió Dani
  // ("tengo miedo de que no se vea muy bien... debería de ser como un
  // botoncito"). Solo se consulta la BD la primera vez que alguien lo
  // despliega, no en cada carga de la página -- no tiene sentido pagar
  // esa consulta para algo que la mayoría de las veces se queda cerrado.
  // -----------------------------------------------------------------------
  let orgChartLoaded = false;
  function initOrgChart() {
    const details = document.getElementById("org-chart-details");
    details.open = false;
    orgChartLoaded = false;
    details.addEventListener("toggle", () => {
      if (details.open && !orgChartLoaded) { orgChartLoaded = true; loadOrgChart(); }
    });
  }

  async function loadOrgChart() {
    const list = document.getElementById("org-chart-list");
    list.innerHTML = '<p class="hint" style="margin:0;">Loading…</p>';
    const scopeNotice = document.getElementById("org-chart-scope-notice");
    if (scopeNotice) {
      scopeNotice.textContent = myTeamSeason
        ? _t("Showing {team} — {season}'s own staff, plus anyone who directs the whole club.", { team: myTeamName, season: myTeamSeason })
        : "";
      scopeNotice.style.display = myTeamSeason ? "block" : "none";
    }
    const { data, error } = await supabaseClient
      .from("memberships")
      .select("user_id, role, team_season, team_name, team_category, team_gender, profiles(full_name)")
      .eq("organization_id", currentOrgId)
      .eq("status", "active");
    if (error) { console.error("loadOrgChart error:", error); list.innerHTML = '<p class="hint" style="margin:0;">Couldn\'t load this right now.</p>'; return; }
    // Si YO estoy acotado a un equipo (myTeamSeason), muestro solo la
    // gente de ESE equipo más quien dirige el club entero (team_season
    // vacío -- esas personas dirigen también mi equipo, aunque no
    // aparezcan acotadas a él). Si yo veo todo el club, se ve todo el
    // mundo sin filtrar.
    const rows = (data || []).filter((m) =>
      !myTeamSeason || !m.team_season || (m.team_season === myTeamSeason && m.team_name === myTeamName)
    );
    if (rows.length === 0) { list.innerHTML = '<p class="hint" style="margin:0;">Nobody to show yet.</p>'; return; }
    // Dani 2026-09-29 (misma captura que en Dashboard -- "DOT" repetido dos
    // veces, ambas diciendo solo "COACH" sin nada que las distinga): desde
    // que una persona puede tener varias filas de membership para el mismo
    // club (una por equipo del que es coach, step81), esta lista podía
    // enseñar el mismo nombre repetido sin decir de qué equipo era cada
    // fila -- parecía un fallo, no equipos distintos. Se agrupa por
    // persona (user_id) y se enseña, junto al rol, la lista de equipos de
    // los que es coach (p. ej. "Coach · U8, U10") en vez de una fila por
    // equipo. Mismo criterio que loadDashOrgChart() en dashboard.html,
    // palabra por palabra (como el resto de esta función).
    //
    // Dani 2026-09-29 (segunda vuelta, captura con "COACH · DEL BASKET
    // SAINT SULPICE" -- el nombre del club, no un equipo real): ver
    // pivotMembershipScopeLabel() en org-switcher.js -- team_name a secas
    // no distingue dos equipos con el mismo nombre, solo la categoría/
    // género lo hace (step85).
    const byPerson = new Map();
    rows.forEach((m) => {
      const key = m.user_id || ((m.profiles && m.profiles.full_name) || "?");
      if (!byPerson.has(key)) byPerson.set(key, { name: (m.profiles && m.profiles.full_name) || _t("Someone"), isAdmin: false, scopes: new Set() });
      const person = byPerson.get(key);
      if (m.role === "admin") person.isAdmin = true;
      person.scopes.add(pivotMembershipScopeLabel(m));
    });
    const byName = (a, b) => a.name.localeCompare(b.name);
    const people = Array.from(byPerson.values()).sort(byName);
    const admins = people.filter((p) => p.isAdmin);
    const coaches = people.filter((p) => !p.isAdmin);
    const rowHtml = (p, label) => {
      const scopes = Array.from(p.scopes).sort((a, b) => (a === "whole club" ? -1 : b === "whole club" ? 1 : a.localeCompare(b, undefined, { numeric: true })));
      return `
      <div style="display:flex; align-items:center; justify-content:space-between; padding:7px 0; border-bottom:1px solid var(--line); gap:10px;">
        <span data-i18n-skip>${escapeHtml(p.name)}</span>
        <span data-i18n-skip style="font-size:11.5px; font-weight:600; color:var(--muted); text-transform:uppercase; text-align:right;">${_t(label)} · ${escapeHtml(scopes.map(pivotScopeShown).join(", "))}</span>
      </div>`;
    };
    list.innerHTML = admins.map((p) => rowHtml(p, "Admin")).join("") + coaches.map((p) => rowHtml(p, "Coach")).join("");
  }

  // ============================================================================
  // 10. CHANGING A MEMBER
  // Limits a person to one team, approves or blocks them, changes their role or removes them from
  // the club.
  // ============================================================================

  // Dani, test funcional ronda 30 (hallazgo ALTO nº2, verificado con la
  // RLS real de can_manage_membership_row/step54): un admin acotado a un
  // equipo que intenta tocar una fila de OTRO equipo del mismo club no
  // recibe ningún error de Postgres -- la política simplemente no
  // selecciona esa fila para el UPDATE/DELETE, así que PostgREST
  // devuelve "éxito" con 0 filas afectadas. Sin `.select()` en la
  // llamada no hay forma de distinguir eso de un cambio real, así que el
  // código de abajo mostraba "Member blocked"/"Role updated."/etc.
  // igual, aunque la base de datos no hubiera cambiado nada. Se añade
  // `.select()` a las cuatro escrituras de esta pantalla y se trata "0
  // filas devueltas, sin error" como el fallo silencioso que es.
  const SCOPE_BLOCKED_MSG = "That didn't go through — this member is scoped to a different team than you manage, so the change was blocked.";

  async function setTeamScope(membershipId, season, team, teamCategory, teamGender) {
    try {
      const { data, error } = await supabaseClient.from("memberships")
        .update({ team_season: season, team_name: team, team_category: teamCategory || null, team_gender: teamGender || null })
        .eq("id", membershipId).select("id");
      if (error) throw error;
      if (!data || data.length === 0) { showMessage(SCOPE_BLOCKED_MSG, "error"); await loadMembers(); return; }
      const catGender = [teamCategory, teamGender ? _t(teamGender) : ""].filter(Boolean).join(" ");
      showMessage(season ? _t("Scoped to {team} — {season} only.", { team: `${team}${catGender ? ` · ${catGender}` : ""}`, season }) : "Scoped to the whole club again.", "success");
      // Dani 2026-09-29 (captura: acota a Daniel a "U10 Mixed" aquí arriba,
      // pero "Team org chart" -- la tarjeta de más abajo en esta misma
      // página -- seguía diciendo "Whole club"): esa tarjeta solo consulta
      // la base de datos la PRIMERA vez que se despliega (initOrgChart(),
      // para no pagar esa consulta si nadie la abre nunca). Si ya estaba
      // abierta cuando cambiabas el equipo de alguien aquí, se quedaba
      // con los datos de antes del cambio -- no volvía a mirar la base de
      // datos sola. Si ya se cargó una vez (orgChartLoaded), se refresca
      // aquí mismo para que diga lo correcto sin tener que recargar la
      // página entera.
      if (orgChartLoaded) loadOrgChart();
    } catch (err) {
      showMessage(err.message || "Couldn't change that scope.", "error");
    }
  }


  async function changeStatus(membershipId, newStatus, rowEl) {
    try {
      const { data, error } = await supabaseClient.from("memberships").update({ status: newStatus }).eq("id", membershipId).select("id");
      if (error) throw error;
      if (!data || data.length === 0) { showMessage(SCOPE_BLOCKED_MSG, "error"); await loadMembers(); return; }
      showMessage(newStatus === "blocked" ? "Member blocked — they've lost access to this club." : "Member reactivated.", "success");
      await loadMembers();
      // Dani 2026-09-29: mismo motivo que en setTeamScope -- bloquear/
      // reactivar a alguien cambia quién aparece en "Team org chart" (esa
      // tarjeta solo enseña status="active"), pero si ya estaba abierta no
      // se refrescaba sola.
      if (orgChartLoaded) loadOrgChart();
    } catch (err) {
      showMessage(err.message || "Couldn't change that member's status.", "error");
    }
  }

  async function changeRole(membershipId, newRole, rowEl) {
    try {
      const { data, error } = await supabaseClient.from("memberships").update({ role: newRole }).eq("id", membershipId).select("id");
      if (error) throw error;
      if (!data || data.length === 0) { showMessage(SCOPE_BLOCKED_MSG, "error"); await loadMembers(); return; }
      showMessage("Role updated.", "success");
      // Dani 2026-09-29: mismo motivo que en setTeamScope -- Admin/Coach es
      // justo lo que enseña "Team org chart" junto al equipo.
      if (orgChartLoaded) loadOrgChart();
    } catch (err) {
      showMessage(err.message || "Couldn't change that role.", "error");
      await loadMembers(); // remettre le select à la vraie valeur si ça a échoué
    }
  }

  async function removeMember(membershipId, rowEl) {
    if (!await pivotConfirm("Remove this person from the club?")) return;
    try {
      const { data, error } = await supabaseClient.from("memberships").delete().eq("id", membershipId).select("id");
      if (error) throw error;
      if (!data || data.length === 0) { showMessage(SCOPE_BLOCKED_MSG, "error"); await loadMembers(); return; }
      rowEl.remove();
      // Dani 2026-09-29: mismo motivo que en setTeamScope -- quien se quita
      // de aquí debe desaparecer también de "Team org chart" sin recargar.
      if (orgChartLoaded) loadOrgChart();
    } catch (err) {
      showMessage(err.message || "Couldn't remove that member.", "error");
    }
  }

  // ============================================================================
  // 11. PREPARING AND SAVING THE LOGO
  // Turns any picture into a PNG of at most 512 px, removes a plain background, and uploads it.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Convertit toujours l'image choisie en PNG (peu importe le format
  // d'origine), redimensionnée pour ne pas dépasser 512px de large ou
  // haut -- garde le nom de fichier final toujours prévisible.
  // -----------------------------------------------------------------------
  // Sea cual sea la imagen que suba alguien (una foto de 8 megas del
  // celular, un rectángulo raro, lo que sea), esto siempre la deja
  // igual: recortada al cuadrado centrado, nunca más grande de 300×300,
  // y en WebP (bastante más liviano que PNG para este tipo de imagen,
  // y a diferencia de JPG sigue soportando fondo transparente si la
  // imagen original lo tenía).
  function fileToSquareLogoBlob(file, maxSize) {
    maxSize = maxSize || 400;
    return new Promise((resolve, reject) => {
      const img = new Image();
      const reader = new FileReader();
      reader.onload = () => {
        img.onload = () => {
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;
          const outSize = Math.min(maxSize, side); // nunca agranda una imagen chica, solo achica las grandes
          const canvas = document.createElement("canvas");
          canvas.width = outSize; canvas.height = outSize;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);
          removeUniformBackground(ctx, outSize, outSize);
          canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't process that image."))), "image/webp", 0.85);
        };
        img.onerror = () => reject(new Error("That doesn't look like a valid image."));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error("Couldn't read that file."));
      reader.readAsDataURL(file);
    });
  }

  /**
   * Heurística simple para volver transparente un fondo liso -- mismo
   * criterio que en team-tree.js (el logo por equipo): "derrama" la
   * transparencia desde todo el borde de la imagen hacia adentro,
   * mientras el color siga siendo parecido al de la esquina. Un
   * elemento interno del logo con un color parecido al fondo no se ve
   * afectado, porque no está conectado con el borde real.
   */
  function removeUniformBackground(ctx, w, h, tolerance) {
    tolerance = tolerance == null ? 28 : tolerance;
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const bg = [data[0], data[1], data[2]];

    function closeToBg(i) {
      const dr = data[i] - bg[0], dg = data[i + 1] - bg[1], db = data[i + 2] - bg[2];
      return Math.sqrt(dr * dr + dg * dg + db * db) <= tolerance;
    }

    const visited = new Uint8Array(w * h);
    const stack = [];
    for (let x = 0; x < w; x++) { stack.push(x, 0); stack.push(x, h - 1); }
    for (let y = 0; y < h; y++) { stack.push(0, y); stack.push(w - 1, y); }

    while (stack.length) {
      const y = stack.pop(); const x = stack.pop();
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const vi = y * w + x;
      if (visited[vi]) continue;
      visited[vi] = 1;
      const i = vi * 4;
      if (!closeToBg(i)) continue;
      data[i + 3] = 0;
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
    }

    ctx.putImageData(imgData, 0, 0);
  }

  els.logoInput.addEventListener("change", async () => {
    const file = els.logoInput.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showMessage("That file is over 2 MB — pick a smaller one.", "error");
      els.logoInput.value = "";
      return;
    }
    try {
      pendingBlob = await fileToSquareLogoBlob(file, 400);
      const url = URL.createObjectURL(pendingBlob);
      els.logoPreview.innerHTML = `<img src="${url}" />`;
      els.logoSaveBtn.disabled = false;
    } catch (err) {
      showMessage(err.message || "Couldn't read that image.", "error");
    }
  });

  els.logoSaveBtn.addEventListener("click", async () => {
    if (!pendingBlob || !currentOrgId) return;
    els.logoSaveBtn.disabled = true;
    try {
      const { error } = await supabaseClient.storage
        .from("logos")
        .upload(`${currentOrgId}/logo.png`, pendingBlob, { upsert: true, contentType: "image/webp" });
      if (error) throw error;
      showMessage("Logo updated.", "success");
    } catch (err) {
      showMessage(err.message || "Couldn't upload the logo.", "error");
    } finally {
      els.logoSaveBtn.disabled = false;
    }
  });

// ============================================================================
// 12. LOG OUT AND DELETE ACCOUNT
// Explains what will be deleted and sends the request to delete the login.
// ============================================================================


els.logoutBtn.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  // -----------------------------------------------------------------------
  // Borrar mi cuenta y mis datos -- se pregunta QUÉ, no se borra todo a
  // ciegas. Salir de un club (o borrarlo entero si soy el único admin)
  // se puede hacer al instante desde aquí. Borrar el propio inicio de
  // sesión necesita permisos que el navegador nunca tiene por diseño de
  // seguridad -- eso se convierte en una solicitud real, no un mensaje
  // cualquiera.
  // -----------------------------------------------------------------------
  let myUserId = null;

  async function loadDeleteAccountSection() {
    const { data: mine } = await supabaseClient
      .from("memberships").select("id, organization_id, role, organizations(name)")
      .eq("user_id", myUserId).eq("status", "active");
    const container = document.getElementById("delete-account-memberships");
    if (!mine || mine.length === 0) { container.innerHTML = '<p class="hint" style="margin:0;">You\'re not an active member of any club.</p>'; return; }

    container.innerHTML = "";
    for (const m of mine) {
      const { count: otherAdmins } = m.role === "admin"
        ? await supabaseClient.from("memberships").select("id", { count: "exact", head: true })
            .eq("organization_id", m.organization_id).eq("role", "admin").eq("status", "active").neq("user_id", myUserId)
        : { count: null };
      const isSoleAdmin = m.role === "admin" && (otherAdmins || 0) === 0;
      const row = document.createElement("div");
      row.style.cssText = "display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 0; border-bottom:1px solid var(--line); font-size:13px;";
      const orgName = (m.organizations && m.organizations.name) || "?";
      const btnLabel = isSoleAdmin ? "Delete this club entirely" : "Leave this club";
      row.innerHTML = `<span><span data-i18n-skip>${escapeHtml(orgName)}</span> <span class="hint" style="font-size:11.5px;">(${escapeHtml(isSoleAdmin ? _t("{role}, only admin", { role: _t(m.role) }) : _t(m.role))})</span></span>
        <button data-id="${m.id}" data-org="${m.organization_id}" data-sole="${isSoleAdmin}" data-name="${escapeHtml(orgName)}" style="background:none; border:1px solid var(--line); border-radius:6px; padding:5px 10px; font-size:12px; cursor:pointer; color:${isSoleAdmin ? "#991b1b" : "var(--ink)"};">${btnLabel}</button>`;
      container.appendChild(row);
    }
    container.querySelectorAll("button[data-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const isSole = btn.dataset.sole === "true";
        const name = btn.dataset.name;
        if (isSole) {
          if (!await pivotConfirm(_t("Delete \"{name}\" ENTIRELY? This removes the club and everything in it — roster, exercises, assessments, matches, everything. This can't be undone.", { name }))) return;
          if (!await pivotConfirm(_t("Really sure? Type-to-confirm isn't available here, so this is your last check: delete \"{name}\" for good?", { name }))) return;
          const { error } = await supabaseClient.from("organizations").delete().eq("id", btn.dataset.org);
          if (error) { showMessage(error.message, "error"); return; }
          showMessage(_t("\"{name}\" has been deleted.", { name }), "success");
        } else {
          if (!await pivotConfirm(_t("Leave \"{name}\"? You'll lose access, but the club's data stays intact for the rest of its members.", { name }))) return;
          const { error } = await supabaseClient.from("memberships").delete().eq("id", btn.dataset.id);
          if (error) { showMessage(error.message, "error"); return; }
          showMessage(_t("You've left \"{name}\".", { name }), "success");
        }
        // Dani 2026-09-17 (ronda30): borrar/salir de un club dejaba el resto
        // de la página (logo, org-switcher, secciones de sharing, roster de
        // equipos...) mostrando datos del club que se acaba de borrar/dejar,
        // porque solo se recargaba esta sección. org-switcher.js ya usa
        // location.reload() tras cambiar de club (mismo tipo de cambio de
        // estado global), así que aquí se hace lo mismo en vez de intentar
        // recargar cada card por separado.
        window.location.reload();
      });
    });
  }

  document.getElementById("request-login-deletion-btn").addEventListener("click", async () => {
    if (!await pivotConfirm("Send a request to delete your PlayPivot login itself (your email/password, not just club memberships)? A person on our side needs to complete this manually.")) return;
    try {
      const { data: admins, error: adminErr } = await supabaseClient.rpc("get_platform_admin_contact");
      if (adminErr || !admins || admins.length === 0) throw new Error("Couldn't find anyone to send this to right now — try again later.");
      const { data: { user } } = await supabaseClient.auth.getUser();
      const body = `[ACCOUNT DELETION REQUEST] Please delete the login itself for ${user.email} (user id: ${myUserId}). Any club memberships have already been handled by this person from Settings.`;
      const { error } = await supabaseClient.from("messages").insert({ sender_id: myUserId, recipient_id: admins[0].id, body });
      if (error) throw error;
      showMessage("Request sent — we'll action it and follow up by email once it's done.", "success");
    } catch (err) {
      showMessage(err.message || "Couldn't send that request.", "error");
    }
  });

  // ============================================================================
  // 13. PAGE START AND TABS
  // Starts the page and shows one tab at a time: club, sharing, export, account.
  // ============================================================================

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    myUserId = data.session.user.id;
    currentUserId = myUserId;
    await loadOrgAndLogo();
    pivotInitTopbarWidgets();
    await loadDeleteAccountSection();
  }
  init();

  // Pestañas de Ajustes (2026-11-06): Club · Compartir · Exportar · Cuenta y legal.
  // Cada tarjeta lleva data-stab; las de otras pestañas se ocultan con una
  // clase (no toca el display que ponen los roles).
  (function initSettingsTabs() {
    const TABS = ["club", "sharing", "exports", "account"];
    const bar = document.getElementById("stab-bar");
    if (!bar) return;
    function show(tab) {
      if (!TABS.includes(tab)) tab = "club";
      document.querySelectorAll(".card[data-stab]").forEach((c) => c.classList.toggle("stab-off", c.dataset.stab !== tab));
      bar.querySelectorAll(".stab").forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle("active", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
      try { sessionStorage.setItem("pivot-settings-tab", tab); } catch (e) {}
    }
    bar.addEventListener("click", (e) => { const b = e.target.closest(".stab"); if (!b) return; show(b.dataset.tab); try { history.replaceState(null, "", "#" + b.dataset.tab); } catch (e2) {} });
    let initial = (location.hash || "").replace("#", "");
    if (!TABS.includes(initial)) { try { initial = sessionStorage.getItem("pivot-settings-tab") || "club"; } catch (e) { initial = "club"; } }
    window.showSettingsTab = show;
    show(initial);
  })();
