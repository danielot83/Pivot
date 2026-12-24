/*
 * modules/dashboard/dashboard.js
 *
 * Dashboard: the first screen after logging in. Calendar, what comes next, what is missing, alerts,
 * recent activity, messages and requests. People without a club get the "you need a club" screen, and
 * the platform admin gets a view of every club.
 *
 * Contents of this file (search for the title):
 *   1. Connection and page elements
 *   2. State and "new request" notice
 *   3. Creating a club
 *   4. Club gate, side menu and links
 *   5. Club and type of view
 *   6. Platform admin: all clubs
 *   7. Platform admin: delete a team's data
 *   8. Platform admin: members of a club
 *   9. Club logo
 *  10. Bell: requests
 *  11. Organisation chart
 *  12. Approve or reject an association
 *  13. Messages
 *  14. No club yet
 *  15. "Join a club" window
 *  16. Finishing the sign-up
 *  17. New version of the terms
 *  18. People who want to join my club
 *  19. Numbers of the club
 *  20. Calendar: teams and colours
 *  21. Calendar: month view
 *  22. Calendar: add or delete
 *  23. Calendar: change month
 *  24. Icons, colours and relative time
 *  25. Hiding notices
 *  26. Getting started
 *  27. What's new
 *  28. Up next and To do
 *  29. Heads up
 *  30. Recent activity
 *  31. Platform numbers
 *  32. Last seen
 *  33. Example teams
 *  34. Welcome window, log out and page start
 */

  // ============================================================================
  // 1. CONNECTION AND PAGE ELEMENTS
  // Database connection and shortcuts to the page elements.
  // ============================================================================
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const els = {
    greeting: document.getElementById("greeting"),
    orgLogoBig: document.getElementById("org-logo-big"),
    orgNameBig: document.getElementById("org-name-big"),
    logoutBtn: document.getElementById("logout-btn"),
    clubStatusText: document.getElementById("club-status-text"),
    msg: document.getElementById("msg"),
    pendingSection: document.getElementById("pending-section"),
    pendingRequests: document.getElementById("pending-requests"),
    assocWidget: document.getElementById("pending-requests-widget"),
    assocBtn: document.getElementById("pending-requests-btn"),
    assocCount: document.getElementById("pending-requests-count"),
    assocPanel: document.getElementById("pending-requests-panel"),
    pendingToast: document.getElementById("pending-request-toast"),
    msgWidget: document.getElementById("messages-widget"),
    msgBtn: document.getElementById("messages-btn"),
    msgCount: document.getElementById("messages-count"),
    msgPanel: document.getElementById("messages-panel"),
    statPlayers: document.getElementById("stat-players"),
    statTeams: document.getElementById("stat-teams"),
    statAssessments: document.getElementById("stat-assessments"),
    statExercises: document.getElementById("stat-exercises"),
    statNotebooks: document.getElementById("stat-notebooks"),
    statPlays: document.getElementById("stat-plays"),
    statMatches: document.getElementById("stat-matches"),
    statWins: document.getElementById("stat-wins"),
    statLosses: document.getElementById("stat-losses"),
  };

  // ============================================================================
  // 2. STATE AND "NEW REQUEST" NOTICE
  // Current club and user, and the small notice that appears when somebody asks to join.
  // ============================================================================

  let currentOrgId = null;
  let currentUserId = null;
  let myTeamSeason = null;
  let myTeamName = null;

  // Dani 2026-09-17 (ronda30-feature): en memoria, no localStorage -- solo
  // necesitamos "ya se lo mostré a este admin en esta carga de página", y
  // loadPendingRequestsWidget() ya se vuelve a llamar tras cada Approve/
  // Reject (línea ~1181), así que no hace falta persistirlo entre sesiones.
  // Se guarda "association_id:organization_id" porque una solicitud de
  // asociación no tiene un id propio en la fila (club_association_members
  // es una tabla de unión sin id propio expuesto aquí).
  const seenPendingRequestKeys = new Set();
  let pendingRequestToastTimer = null;

  function showPendingRequestToast(count) {
    if (!els.pendingToast) return;
    els.pendingToast.innerHTML = `
      <span>${count > 1 ? `You have ${count} new requests to review.` : "You have a new request to review."}</span>
      <button type="button" class="pivot-toast-close" aria-label="Dismiss">&times;</button>
    `;
    els.pendingToast.style.display = "flex";
    els.pendingToast.querySelector(".pivot-toast-close").addEventListener("click", () => { els.pendingToast.style.display = "none"; });
    clearTimeout(pendingRequestToastTimer);
    pendingRequestToastTimer = setTimeout(() => { els.pendingToast.style.display = "none"; }, 8000);
  }
  let isPlatformController = false;
  let canValidateAssociations = false;

  // ============================================================================
  // 3. CREATING A CLUB
  // Called from the club selector (shared/navigation/org-switcher.js), also from other pages through
  // ?openClubAction=create or join.
  // ============================================================================

  // Expuestas en window porque org-switcher.js (archivo compartido, sin
  // acceso directo a supabaseClient de esta página) las llama cuando
  // alguien elige "+ Create a new club" / "+ Join a club" en el selector.
  window.pivotCreateClub_ = async function (name) {
    try {
      // Dani, 2026-09-30: "de nuevo salen los pinches carnales" -- un club
      // volvía a aparecer en su selector después de haber desactivado OTRO
      // club con el mismo nombre. No es que algo lo "reactivara": no hay
      // ningún código en la app que ponga organizations.is_active de
      // vuelta a true (se revisó a fondo) -- organizations.name nunca ha
      // sido único a propósito (dos clubes reales distintos pueden
      // coincidir de nombre), así que cada vez que alguien usa "+ Create a
      // new club" con un nombre que ya tenía, se crea una fila NUEVA y
      // aparte, no se reutiliza la de antes. Desactivar una no toca a la
      // otra -- con varias filas duplicadas creadas sin querer (fácil de
      // hacer si se confunde este botón con "añadir un equipo nuevo DENTRO
      // del club", ver playpivot-terminologia-club-equipo), ir
      // desactivando una y viendo "aparecer" la siguiente se siente como
      // que algo la reactiva, aunque en realidad son clubes-fila distintos.
      // Este aviso corta el problema de raíz: si ya eres miembro activo de
      // un club con este mismo nombre, se pregunta antes de crear otro.
      const { data: existingMine } = await supabaseClient
        .from("memberships")
        .select("organizations(name)")
        .eq("user_id", currentUserId)
        .eq("status", "active");
      const alreadyHasSameName = (existingMine || []).some((m) => ((m.organizations && m.organizations.name) || "").trim().toLowerCase() === name.trim().toLowerCase());
      if (alreadyHasSameName && !await pivotConfirm(`You're already a member of a club called "${name}" — create ANOTHER separate one with the same name? (If you meant to add a new TEAM inside your existing club instead, cancel and use "+ New season/team" there.)`)) {
        return;
      }
      // BUG arreglado (Dani, voz, 2026-10-04: "cuando creas un club nuevo no
      // sale nada y luego vuelves a crear uno y salen dos veces"): este
      // insert manual era REDUNDANTE y rompía el flujo. El trigger
      // `on_organization_created` (SECURITY DEFINER, base de datos) ya
      // inserta automáticamente la membresía admin/active del creador en
      // cuanto se crea la fila en `organizations` -- corre DENTRO del mismo
      // INSERT, así que para el momento en que este código recibe `org` de
      // vuelta, esa membresía YA EXISTE. El insert manual de abajo intentaba
      // crear la MISMA fila otra vez (mismo organization_id + user_id, sin
      // equipo) y chocaba contra el índice único
      // `memberships_org_user_whole_club_key` (step81) -- error 23505,
      // capturado por el catch de aquí abajo, que mostraba "Couldn't create
      // that club" y NUNCA llegaba a hacer reload. El club SÍ se había
      // creado de verdad (por el trigger) pero la pantalla no cambiaba nada
      // -- "no sale nada". Repetir la acción creaba un SEGUNDO club, con el
      // mismo problema -- y como ninguno de los dos intentos llegó a hacer
      // reload, los dos clubes reales (el primero y el segundo) solo se
      // veían de golpe la próxima vez que la página cargaba de verdad --
      // "salen dos veces". Quitar este insert manual (dejar que el trigger
      // haga su trabajo) deja: un solo club creado, un solo admin, reload
      // inmediato, sin error.
      const { data: org, error: orgErr } = await supabaseClient.from("organizations").insert({ name }).select().single();
      if (orgErr) throw orgErr;
      pivotSetStoredOrgId(org.id);
      window.location.reload();
    } catch (err) {
      showMessage(friendlyJoinRequestError(err, "Couldn't create that club."), "error");
    }
  };

  // Nico (coach), vía Dani, 2026-09-16: el viejo pivotJoinClub_ (unirse
  // escribiendo el nombre EXACTO del club, en un prompt()) se sustituyó
  // por el modal con desplegables openJoinClubModal() (ver más abajo,
  // junto a performClubAction) -- ese modal ya elige club Y equipo, y
  // permite pedir un equipo nuevo. Se quita esta función porque ya no la
  // llama nadie (ver checkOpenClubActionParam abajo y org-switcher.js).

  // A petición de Dani (Nico, coach nuevo, no podía pedir acceso a un
  // club desde Settings): org-switcher.js manda aquí con
  // ?openClubAction=create|join cuando alguien elige "+ Create a new
  // club"/"+ Join a club" desde el desplegable de CUALQUIER otra página
  // -- ahí esas dos opciones no podían hacer nada de verdad (las
  // funciones de arriba solo existen en este fichero). Esto termina la
  // misma acción nada más cargar el Dashboard -- "join" abre el modal de
  // club+equipo en vez del viejo prompt() de nombre exacto.
  async function checkOpenClubActionParam() {
    const action = new URLSearchParams(window.location.search).get("openClubAction");
    if (!action) return;
    history.replaceState(null, "", window.location.pathname);
    if (action === "create") {
      const name = await pivotPrompt("Name of your new club:");
      if (name && name.trim()) window.pivotCreateClub_(name.trim());
    } else if (action === "join") {
      openJoinClubModal();
    }
  }

  // ============================================================================
  // 4. CLUB GATE, SIDE MENU AND LINKS
  // Hides the app content until the user belongs to a club, and opens or closes the menu on phones.
  // ============================================================================

  function applyClubGate(hasAccess) {
    document.getElementById("app-gated-content").style.display = hasAccess ? "flow-root" : "none";
    document.getElementById("no-club-gate").style.display = hasAccess ? "none" : "block";
  }

  // -----------------------------------------------------------------------
  // Sidebar : ouverture/fermeture sur mobile (hamburger), et le petit bloc
  // utilisateur en bas (avatar avec initiale, nom, rôle).
  // -----------------------------------------------------------------------
  const sidebarEl = document.getElementById("sidebar");
  const sidebarOverlayEl = document.getElementById("sidebar-overlay");
  function openSidebar() { sidebarEl.classList.add("open"); sidebarOverlayEl.classList.add("visible"); }
  function closeSidebar() { sidebarEl.classList.remove("open"); sidebarOverlayEl.classList.remove("visible"); }
  document.getElementById("hamburger-btn").addEventListener("click", openSidebar);
  document.getElementById("sidebar-close-btn").addEventListener("click", closeSidebar);
  sidebarOverlayEl.addEventListener("click", closeSidebar);
  // Fermer le menu automatiquement après avoir cliqué un lien (mobile).
  document.querySelectorAll(".sidebar-link").forEach((link) => link.addEventListener("click", closeSidebar));

  function updateSidebarUser(name, role) {
    if (name) {
      document.getElementById("sidebar-user-name").textContent = name;
      document.getElementById("sidebar-user-avatar").textContent = name.trim().charAt(0).toUpperCase() || "?";
    }
    if (role) document.getElementById("sidebar-user-role").textContent = role;
  }

  function showMessage(text, type) { els.msg.textContent = (type === "error" ? "⚠ " : "✓ ") + text; els.msg.className = "msg " + type; }

  // -----------------------------------------------------------------------
  // Pages réelles pour les modules déjà construits ; les autres pointent
  // encore vers la fiche explicative (module.html) en attendant.
  // -----------------------------------------------------------------------
  const REAL_PAGES = { roster: "roster.html", assessment: "assessment.html", plays: "play_design.html", match: "match.html", exercises: "exercises.html", library: "library.html", training: "training.html", stats: "compare.html" };
  function linkForModule(m) {
    return pivotUrl(REAL_PAGES[m.key] || `module.html?m=${m.key}`);
  }

  // ============================================================================
  // 5. CLUB AND TYPE OF VIEW
  // Decides what to show: no club, a normal club, or "all clubs" for the platform admin.
  // ============================================================================

  async function loadMyOrganization(user) {
   try {
    // le nom du profil, pour dire "Welcome, Daniel" plutôt que l'email
    const { data: profile } = await supabaseClient.from("profiles").select("full_name, is_platform_controller, is_association_validator, onboarded_at, newsletter_opt_in, terms_accepted_at").eq("id", user.id).maybeSingle();
    // El estado de aceptación de privacidad ahora se muestra en
    // privacy.html directamente, no aquí en el Dashboard.
    const displayName = (profile && profile.full_name) || user.email;
    els.greeting.textContent = `Welcome, ${displayName}`;
    isPlatformController = !!(profile && profile.is_platform_controller);
    updateSidebarUser(displayName, isPlatformController ? "Platform admin" : null);
    if (profile && !profile.onboarded_at) document.getElementById("onboard-overlay").style.display = "flex";
    canValidateAssociations = isPlatformController || !!(profile && profile.is_association_validator);

    const { data, error } = await supabaseClient
      .from("memberships")
      .select("organization_id, status, role, team_season, team_name, organizations(name, is_active)")
      .eq("status", "active")
      .eq("user_id", currentUserId);

    if (error) console.error("loadMyOrganization error:", error);

    // El nombre del club (o "Admin general") y el rol se muestran juntos,
    // en una sola línea, más abajo -- ya no hace falta este texto aparte.

    if (error) console.error("loadMyOrganization error:", error);
    if ((error || !data || data.length === 0) && !isPlatformController) {
      els.clubStatusText.textContent = "You're not an active member of any club or association yet.";
      applyClubGate(false);
      await renderNoClubGate();
      return null;
    }
    const chosen = await pivotResolveActiveOrg(data, { isPlatformController, supabaseClient, supportsAdminView: true });
    if (!chosen) {
      els.clubStatusText.textContent = "You're not an active member of any club or association yet.";
      // Un contrôleur de plateforme sans club à lui garde quand même accès
      // (il gère toute la plateforme) -- tout le monde d'autre reste bloqué
      // tant qu'il n'a pas rejoint ou créé un club.
      applyClubGate(isPlatformController);
      await renderNoClubGate();
      pivotRenderOrgSwitcher("org-switcher", data, null, { isPlatformController, supportsAdminView: true });
      return null;
    }
    applyClubGate(true);
    pivotRenderOrgSwitcher("org-switcher", data, chosen.organization_id, { isPlatformController, supportsAdminView: true });

    if (chosen.is_admin_view) {
      // Vista de Admin general: nada de club concreto -- estadísticas de
      // toda la plataforma + la tabla con cada club.
      currentOrgId = null;
      document.getElementById("normal-view-only").style.display = "none";
      document.getElementById("admin-view-only").style.display = "block";
      document.getElementById("sidebar-admin-badge").style.display = "block";
      updateSidebarUser(null, "Platform admin");
      els.orgNameBig.textContent = "";
      els.orgLogoBig.style.display = "none";
      els.clubStatusText.textContent = "Admin general — access to every club";
      loadAdminClubsTable();
      return null;
    }

    document.getElementById("normal-view-only").style.display = "flow-root";
    document.getElementById("admin-view-only").style.display = "none";
    document.getElementById("sidebar-admin-badge").style.display = "none";
    currentOrgId = chosen.organization_id;
    // El rol que se muestra es el TUYO en ESTE club concreto -- aunque
    // también seas platform admin, si tienes una membresía real aquí
    // (como "DEL", donde eres admin de verdad) se ve "Club admin", no
    // "Platform admin" -- eso solo aparece cuando estás fisgoneando un
    // club del que no eres miembro (browsing_as_platform_admin).
    const roleLabel = chosen.role === "admin" ? "Club admin" : "Coach";
    updateSidebarUser(null, roleLabel);
    const orgName = (chosen.organizations && chosen.organizations.name) || "";
    els.orgNameBig.textContent = orgName;
    els.clubStatusText.textContent = orgName ? `${orgName} — ${roleLabel}${chosen.browsing_as_platform_admin ? " (browsing as platform admin)" : ""}` : "";
    loadOrgLogo(currentOrgId, orgName);
    loadPendingRequestsWidget();
    // Dani, 2026-09-16: "una cosa en dashboard que deberia de aparecer es
    // el organigrama de tu equipo" -- misma tarjeta plegada por defecto
    // que ya existía en Settings, también aquí para que no haga falta
    // salir del Dashboard para ver quién dirige el equipo/club.
    myTeamSeason = chosen.team_season || null;
    myTeamName = chosen.team_name || null;
    initDashOrgChart();
    return currentOrgId;
   } catch (err) {
    console.error("loadMyOrganization error:", err);
    els.msg.textContent = "⚠ Something went wrong loading the Dashboard: " + (err.message || String(err));
    els.msg.className = "msg error";
    els.msg.style.display = "block";
    document.getElementById("app-gated-content").style.display = "flow-root";
    document.getElementById("normal-view-only").style.display = "none";
    document.getElementById("admin-view-only").style.display = "none";
    return null;
   }
  }

  // ============================================================================
  // 6. PLATFORM ADMIN: ALL CLUBS
  // Table with every club, its numbers and its actions.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Vista de Admin general: cada club activo de la plataforma, con sus
  // números clave y un botón para entrar directamente (desde ahí, la
  // gestión de roles/miembros de ESE club ya existe en su Settings).
  // -----------------------------------------------------------------------
  let adminClubsRowsCache = [];

  async function loadAdminClubsTable() {
    const container = document.getElementById("admin-clubs-table");
    try {
      const { data: orgs } = await supabaseClient.from("organizations").select("id, name").eq("is_active", true).order("name");
      if (!orgs || orgs.length === 0) {
        container.innerHTML = '<p style="padding:16px; color:var(--muted); font-size:14.5px;">No clubs yet.</p>';
        return;
      }
      const rows = await Promise.all(orgs.map(async (org) => {
        // "Players" aquí tiene que contar lo mismo que "Players" en el
        // resumen de la plataforma (loadPlatformStats) -- antes esta
        // columna contaba TODAS las filas de players, incluidos los
        // equipos de ejemplo (Bulls/Celtics) que carga el botón "Load
        // example team", así que un club con datos de ejemplo mostraba
        // aquí muchos más jugadores de los que el total de la plataforma
        // contaba. Reutilizamos la misma query que ya usaba teamCount
        // (season, team) para filtrar ejemplos también en playerCount, en
        // vez de una query de count aparte.
        const [{ count: matchCount }, { data: playerRows }, { data: teamRows }, { data: memberRows }] = await Promise.all([
          supabaseClient.from("matches").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
          pivotFetchAll((o) => supabaseClient.from("players").select("season, team, team_category, team_gender", o).eq("organization_id", org.id)),
          pivotFetchAll((o) => supabaseClient.from("teams").select("season, team, team_category, team_gender", o).eq("organization_id", org.id)),
          supabaseClient.from("memberships").select("profiles(full_name)").eq("organization_id", org.id).eq("status", "active"),
        ]);
        const realPlayerRows = playerRows ? playerRows.filter((r) => !isExampleTeam(r.season, r.team)) : [];
        const playerCount = realPlayerRows.length;
        // Mismo criterio que loadStats() (vista de un club): un equipo es
        // team+categoría+género, no solo el nombre -- si no, "DEL" con U8
        // y U10 cuenta como 1 equipo en vez de 2.
        // 2026-09-30 (Dani, mismo hallazgo que en loadStats(): un equipo
        // recién creado sin jugadores todavía no contaba aquí tampoco):
        // mergeTeamRows junta `players` con la tabla `teams` de verdad, así
        // un equipo vacío también cuenta.
        const realTeamRows = mergeTeamRows(realPlayerRows, teamRows).filter((r) => !isExampleTeam(r.season, r.team));
        const teamCount = new Set(realTeamRows.map((r) => `${r.season}|${teamRosterKey(r.team, r.team_category, r.team_gender)}`)).size;
        const memberNames = (memberRows || []).map((m) => (m.profiles && m.profiles.full_name) || "").filter(Boolean);
        return { org, playerCount, matchCount: matchCount ?? 0, teamCount, memberNames };
      }));
      adminClubsRowsCache = rows;

      container.innerHTML = `
        <div style="padding:12px 16px; border-bottom:1px solid var(--line);">
          <input id="admin-clubs-search" type="text" placeholder="Search people/clubs…" style="width:100%; max-width:280px; padding:7px 10px; border:1px solid var(--line); border-radius:6px; font-size:14.5px;" />
        </div>
        <table style="width:100%; border-collapse:collapse; font-size:14.5px;">
          <thead>
            <tr style="border-bottom:1px solid var(--line); text-align:left;">
              <th style="padding:10px 16px; font-weight:600; color:var(--muted); font-size:12.5px; text-transform:uppercase;">Club</th>
              <th style="padding:10px 16px; font-weight:600; color:var(--muted); font-size:12.5px; text-transform:uppercase;">Teams</th>
              <th style="padding:10px 16px; font-weight:600; color:var(--muted); font-size:12.5px; text-transform:uppercase;">Players</th>
              <th style="padding:10px 16px; font-weight:600; color:var(--muted); font-size:12.5px; text-transform:uppercase;">Matches</th>
              <th style="padding:10px 16px;"></th>
            </tr>
          </thead>
          <tbody id="admin-clubs-tbody"></tbody>
        </table>`;

      renderAdminClubsRows(rows);
      document.getElementById("admin-clubs-search").addEventListener("input", (e) => {
        const q = e.target.value.trim().toLowerCase();
        renderAdminClubsRows(rows.filter((r) =>
          r.org.name.toLowerCase().includes(q) || r.memberNames.some((n) => n.toLowerCase().includes(q))
        ));
      });
    } catch (err) {
      console.error("loadAdminClubsTable error:", err);
      container.innerHTML = `<p style="padding:16px; color:#991b1b; font-size:14.5px;">Couldn't load the clubs table: ${escapeHtml(err.message || String(err))}</p>`;
    }
  }

  function renderAdminClubsRows(rows) {
    const tbody = document.getElementById("admin-clubs-tbody");
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="padding:16px; color:var(--muted);">No clubs match that search.</td></tr>`;
      return;
    }
    // Dani, 2026-09-30 ("de nuevo salen los pinches carnales"): organizations.name
    // nunca ha sido único -- dos filas de club distintas pueden compartir
    // nombre sin que nada en la app lo impida ni lo avise. Cuando eso pasa
    // sin querer (alguien crea "el mismo club" dos veces), desactivar una
    // copia deja la otra intacta y activa -- parece que "se reactiva sola"
    // cuando en realidad es la copia que faltaba por desactivar. Al estar
    // ordenadas por nombre ya quedan una junto a otra, pero sin nada que lo
    // remarque es fácil pasarlas por alto en una lista larga -- este conteo
    // marca con un aviso naranja cualquier nombre que se repita 2+ veces,
    // para verlas TODAS de un vistazo sin tener que leer nombre por nombre.
    const nameCounts = {};
    rows.forEach((r) => { const key = r.org.name.trim().toLowerCase(); nameCounts[key] = (nameCounts[key] || 0) + 1; });
    tbody.innerHTML = rows.map((r) => {
      const isDup = nameCounts[r.org.name.trim().toLowerCase()] > 1;
      return `
      <tr style="border-bottom:1px solid var(--line); ${isDup ? "background:#fff7ed;" : ""}">
        <td style="padding:10px 16px; font-weight:600;">${escapeHtml(r.org.name)}${isDup ? ' <span title="Another active club has this exact same name -- likely an accidental duplicate." style="display:inline-block; margin-left:6px; padding:1px 7px; border-radius:10px; background:#fed7aa; color:#9a3412; font-size:11px; font-weight:700; text-transform:uppercase; vertical-align:middle;">⚠ Duplicate name</span>' : ""}</td>
        <td style="padding:10px 16px;">${r.teamCount}</td>
        <td style="padding:10px 16px;">${r.playerCount}</td>
        <td style="padding:10px 16px;">${r.matchCount}</td>
        <td style="padding:10px 16px; text-align:right;">
          <div style="display:flex; flex-wrap:wrap; justify-content:flex-end; gap:6px 10px;">
            <button class="tree-example" data-manage-org-id="${r.org.id}" style="color:var(--ink); font-weight:600; cursor:pointer; white-space:nowrap;">Manage</button>
            <button class="tree-example" data-msg-org-id="${r.org.id}" data-org-name="${escapeHtml(r.org.name)}" style="color:var(--ink); font-weight:600; cursor:pointer; white-space:nowrap;">✉ Message admin</button>
            <button class="tree-example" data-delete-data-org-id="${r.org.id}" data-org-name="${escapeHtml(r.org.name)}" style="display:inline-flex; align-items:center; gap:5px; color:#b91c1c; font-weight:600; cursor:pointer; white-space:nowrap;"><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M18 7l-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7"/></svg>Delete data…</button>
            <button class="tree-example" data-deactivate-org-id="${r.org.id}" data-org-name="${escapeHtml(r.org.name)}" style="color:#991b1b; font-weight:600; cursor:pointer; white-space:nowrap;">Remove whole club</button>
            <button class="tree-example" data-enter-org-id="${r.org.id}" style="color:var(--accent-deep); font-weight:600; cursor:pointer; white-space:nowrap;">See club →</button>
          </div>
        </td>
      </tr>
      <tr id="admin-manage-row-${r.org.id}" style="display:none;"><td colspan="5" style="padding:14px 16px; background:var(--paper);"><div id="admin-manage-content-${r.org.id}"></div></td></tr>
    `;
    }).join("");

    tbody.querySelectorAll("button[data-enter-org-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        pivotSetStoredOrgId(btn.dataset.enterOrgId);
        window.location.reload();
      });
    });

    tbody.querySelectorAll("button[data-msg-org-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const { data: admin, error } = await supabaseClient
            .from("memberships")
            .select("user_id, profiles(full_name)")
            .eq("organization_id", btn.dataset.msgOrgId)
            .eq("role", "admin")
            .eq("status", "active")
            .limit(1)
            .maybeSingle();
          if (error) throw error;
          if (!admin) { showMessage(`No active admin found for "${btn.dataset.orgName}".`, "error"); return; }
          openComposeTo(admin.user_id, (admin.profiles && admin.profiles.full_name) || btn.dataset.orgName);
        } catch (err) {
          showMessage(err.message || "Couldn't find that club's admin.", "error");
        }
      });
    });

    tbody.querySelectorAll("button[data-manage-org-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const orgId = btn.dataset.manageOrgId;
        const row = document.getElementById(`admin-manage-row-${orgId}`);
        const opening = row.style.display === "none";
        row.style.display = opening ? "table-row" : "none";
        if (opening) loadAdminClubMembers(orgId);
      });
    });

    tbody.querySelectorAll("button[data-deactivate-org-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const orgId = btn.dataset.deactivateOrgId;
        const orgName = btn.dataset.orgName;
        const typed = await pivotPrompt(`This hides "${orgName}" from the platform (its data stays, nothing is deleted — you can reactivate it later from Supabase directly). Type the club name to confirm:`);
        if (typed !== orgName) { if (typed !== null) showMessage("Name didn't match — nothing was changed.", "error"); return; }
        try {
          const { error } = await supabaseClient.from("organizations").update({ is_active: false }).eq("id", orgId);
          if (error) throw error;
          showMessage(`"${orgName}" deactivated.`, "success");
          loadAdminClubsTable();
        } catch (err) {
          showMessage(err.message || "Couldn't deactivate that club.", "error");
        }
      });
    });

    tbody.querySelectorAll("button[data-delete-data-org-id]").forEach((btn) => {
      btn.addEventListener("click", () => openDeleteDataPopup(btn.dataset.deleteDataOrgId, btn.dataset.orgName));
    });
  }

  // ============================================================================
  // 7. PLATFORM ADMIN: DELETE A TEAM'S DATA
  // Deletes only the ticked kinds of data of one team and season. The team name has to be typed to
  // confirm.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Popup de borrado selectivo -- a diferencia de "Remove whole club" (que
  // solo desactiva TODO el club), esto permite elegir un equipo/temporada
  // concreto dentro de un club y decidir, categoría por categoría, qué
  // borrar de verdad. exercises y notebooks NO aparecen aquí a propósito:
  // viven a nivel de club, no de equipo (ver step34/step12), así que
  // borrar un equipo no debería tocarlos.
  // -----------------------------------------------------------------------
  async function openDeleteDataPopup(orgId, orgName) {
    const overlay = document.createElement("div");
    overlay.className = "onboard-overlay";
    overlay.id = "delete-data-overlay";
    overlay.innerHTML = `
      <div class="onboard-card" style="max-width:440px;">
        <h2 style="margin-bottom:4px;">Delete data — ${escapeHtml(orgName)}</h2>
        <p style="margin-top:0;">Pick a team/season, then choose exactly what to delete for it. Nothing outside your choices gets touched.</p>
        <div id="delete-data-team-picker"><p style="color:var(--muted);">Loading teams…</p></div>
        <div id="delete-data-checks" style="display:none;">
          <div style="display:flex; flex-direction:column; gap:8px; margin:14px 0;">
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;"><input type="checkbox" data-cat="players" style="width:auto;" /> <span>Roster / players (<span data-count="players">—</span>) — also removes their assessments, match stats and attendance</span></label>
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;"><input type="checkbox" data-cat="matches" style="width:auto;" /> <span>Matches (<span data-count="matches">—</span>)</span></label>
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;"><input type="checkbox" data-cat="trainings" style="width:auto;" /> <span>Training sessions (<span data-count="trainings">—</span>)</span></label>
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;"><input type="checkbox" data-cat="plays" style="width:auto;" /> <span>Plays for this team (<span data-count="plays">—</span>)</span></label>
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;"><input type="checkbox" data-cat="registry" style="width:auto;" /> <span>The team entry itself (just removes it from the team list)</span></label>
          </div>
          <p style="font-size:12.5px; color:var(--muted);">Exercises and notebooks aren't listed — they belong to the whole club, not to one team, so they're never affected here.</p>
        </div>
        <div style="display:flex; gap:8px; margin-top:16px;">
          <button id="delete-data-cancel-btn" class="btn btn-secondary" style="flex:1;">Close</button>
          <button id="delete-data-confirm-btn" class="btn" style="flex:1; background:#991b1b; color:#fff;" disabled>Delete selected</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.querySelector("#delete-data-cancel-btn").addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });

    let selectedSeason = null, selectedTeam = null;

    const { data: playerRows } = await pivotFetchAll((o) => supabaseClient.from("players").select("season, team", o).eq("organization_id", orgId));
    const teamKeys = playerRows ? [...new Set(playerRows.filter((r) => !isExampleTeam(r.season, r.team)).map((r) => `${r.season}|||${r.team}`))] : [];

    const pickerEl = overlay.querySelector("#delete-data-team-picker");
    if (teamKeys.length === 0) {
      pickerEl.innerHTML = `<p style="color:var(--muted);">No teams with data found for this club.</p>`;
      return;
    }
    pickerEl.innerHTML = `
      <select id="delete-data-team-select" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px;">
        <option value="">Choose a team/season…</option>
        ${teamKeys.map((k) => { const [season, team] = k.split("|||"); return `<option value="${escapeHtml(k)}">${escapeHtml(team)} — ${escapeHtml(season)}</option>`; }).join("")}
      </select>`;

    const checksEl = overlay.querySelector("#delete-data-checks");
    const confirmBtn = overlay.querySelector("#delete-data-confirm-btn");
    const checkboxes = () => [...overlay.querySelectorAll("input[data-cat]")];

    const refreshConfirmState = () => {
      confirmBtn.disabled = !selectedTeam || !checkboxes().some((c) => c.checked);
    };

    overlay.querySelector("#delete-data-team-select").addEventListener("change", async (e) => {
      const val = e.target.value;
      if (!val) { checksEl.style.display = "none"; selectedSeason = selectedTeam = null; refreshConfirmState(); return; }
      [selectedSeason, selectedTeam] = val.split("|||");
      checksEl.style.display = "block";
      checkboxes().forEach((c) => { c.checked = false; });
      refreshConfirmState();

      const [{ count: pCount }, { count: mCount }, { count: tCount }, { count: plCount }] = await Promise.all([
        supabaseClient.from("players").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("season", selectedSeason).eq("team", selectedTeam),
        supabaseClient.from("matches").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("season", selectedSeason).eq("team", selectedTeam),
        supabaseClient.from("trainings").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("season", selectedSeason).eq("team", selectedTeam),
        supabaseClient.from("plays").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("season", selectedSeason).eq("team", selectedTeam),
      ]);
      overlay.querySelector('[data-count="players"]').textContent = pCount ?? 0;
      overlay.querySelector('[data-count="matches"]').textContent = mCount ?? 0;
      overlay.querySelector('[data-count="trainings"]').textContent = tCount ?? 0;
      overlay.querySelector('[data-count="plays"]').textContent = plCount ?? 0;
    });

    checksEl.addEventListener("change", refreshConfirmState);

    confirmBtn.addEventListener("click", async () => {
      const chosen = checkboxes().filter((c) => c.checked).map((c) => c.dataset.cat);
      const labels = { players: "Roster/players", matches: "Matches", trainings: "Training sessions", plays: "Plays", registry: "the team entry" };
      const summary = chosen.map((c) => labels[c]).join(", ");
      const typed = await pivotPrompt(`This permanently deletes: ${summary}\nfor "${selectedTeam}" (${selectedSeason}) in "${orgName}". This can't be undone.\n\nType the team name ("${selectedTeam}") to confirm:`);
      if (typed !== selectedTeam) { if (typed !== null) showMessage("Team name didn't match — nothing was deleted.", "error"); return; }

      confirmBtn.disabled = true;
      confirmBtn.textContent = "Deleting…";
      try {
        if (chosen.includes("players")) {
          const { error } = await supabaseClient.from("players").delete().eq("organization_id", orgId).eq("season", selectedSeason).eq("team", selectedTeam);
          if (error) throw error;
        }
        if (chosen.includes("matches")) {
          const { error } = await supabaseClient.from("matches").delete().eq("organization_id", orgId).eq("season", selectedSeason).eq("team", selectedTeam);
          if (error) throw error;
        }
        if (chosen.includes("trainings")) {
          const { error } = await supabaseClient.from("trainings").delete().eq("organization_id", orgId).eq("season", selectedSeason).eq("team", selectedTeam);
          if (error) throw error;
        }
        if (chosen.includes("plays")) {
          const { error } = await supabaseClient.from("plays").delete().eq("organization_id", orgId).eq("season", selectedSeason).eq("team", selectedTeam);
          if (error) throw error;
        }
        if (chosen.includes("registry")) {
          const { error } = await supabaseClient.from("teams").delete().eq("organization_id", orgId).eq("season", selectedSeason).eq("team", selectedTeam);
          if (error) throw error;
        }
        showMessage(`Deleted for "${selectedTeam}": ${summary}.`, "success");
        close();
        loadAdminClubsTable();
      } catch (err) {
        showMessage(err.message || "Something failed partway through — check what's left before retrying.", "error");
        confirmBtn.disabled = false;
        confirmBtn.textContent = "Delete selected";
      }
    });
  }

  // ============================================================================
  // 8. PLATFORM ADMIN: MEMBERS OF A CLUB
  // Changes roles, removes people or writes to them without leaving the Dashboard.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Gestión de roles de un club concreto, desde la vista de Admin general
  // -- sin tener que entrar al club para ir a su Settings. Mismo patrón
  // que Settings (rol admin/coach + quitar del club), con su propio
  // buscador para clubes con muchos miembros.
  // -----------------------------------------------------------------------
  // Reutilizado por la gestión de clubs/miembros del Admin general -- el
  // mismo panel de mensajes de siempre, apuntando a una persona concreta
  // en vez de al soporte de PlayPivot.
  function openComposeTo(recipientId, label) {
    els.msgWidget.scrollIntoView({ behavior: "smooth", block: "center" });
    els.msgPanel.style.display = "block";
    els.msgPanel.innerHTML = `
      <button id="back-to-inbox-btn" style="background:none; border:none; color:var(--muted); font-size:14px; cursor:pointer; padding:0 0 8px;">&larr; Back</button>
      <div style="font-weight:600; margin-bottom:8px;">Message ${escapeHtml(label)}</div>
      <textarea id="new-msg-body" rows="4" placeholder="What's up?" style="width:100%; padding:6px 8px; border:1px solid var(--line); border-radius:6px; font-size:14.5px; margin-bottom:6px; font-family:inherit;"></textarea>
      <button id="new-msg-send-btn" class="nav-btn" style="width:100%;">Send</button>
    `;
    document.getElementById("back-to-inbox-btn").addEventListener("click", () => loadMessagesWidget());
    document.getElementById("new-msg-send-btn").addEventListener("click", async () => {
      const body = document.getElementById("new-msg-body").value.trim();
      if (!body) return;
      const { error: sendErr } = await supabaseClient.from("messages").insert({ sender_id: currentUserId, recipient_id: recipientId, body });
      if (sendErr) { showMessage(sendErr.message || "Couldn't send that.", "error"); return; }
      showMessage("Message sent.", "success");
      openConversationWith = recipientId;
      await loadMessagesWidget();
    });
  }

  async function loadAdminClubMembers(orgId) {
    const content = document.getElementById(`admin-manage-content-${orgId}`);
    content.innerHTML = `<p style="font-size:14px; color:var(--muted);">Loading members…</p>`;
    try {
      const { data, error } = await supabaseClient
        .from("memberships")
        .select("id, user_id, role, status, profiles(full_name)")
        .eq("organization_id", orgId)
        .in("status", ["active", "blocked"]);
      if (error) throw error;

      content.innerHTML = `
        <input class="admin-member-search" type="text" placeholder="Search coaches/admins…" style="width:100%; max-width:240px; padding:6px 10px; border:1px solid var(--line); border-radius:6px; font-size:14px; margin-bottom:10px;" />
        <div class="admin-member-list"></div>`;

      const renderMembers = (list) => {
        const listEl = content.querySelector(".admin-member-list");
        if (list.length === 0) { listEl.innerHTML = `<p style="font-size:14px; color:var(--muted);">No members found.</p>`; return; }
        listEl.innerHTML = list.map((m) => `
          <div style="display:flex; align-items:center; gap:10px; padding:6px 0; border-bottom:1px solid var(--line); font-size:14.5px;">
            <span style="flex:1;">${escapeHtml((m.profiles && m.profiles.full_name) || "—")}${m.status === "blocked" ? ' <span style="color:#991b1b; font-size:12.5px;">(blocked)</span>' : ""}</span>
            <select data-membership-id="${m.id}" style="padding:5px 8px; border:1px solid var(--line); border-radius:6px; font-size:14px;">
              <option value="admin" ${m.role === "admin" ? "selected" : ""}>admin</option>
              <option value="coach" ${m.role === "coach" ? "selected" : ""}>coach</option>
            </select>
            <button data-msg-user-id="${m.user_id}" data-msg-name="${escapeHtml((m.profiles && m.profiles.full_name) || "this person")}" style="background:none; border:none; color:var(--ink); font-size:13.5px; cursor:pointer;" title="Send a message">✉</button>
            <button data-remove-membership-id="${m.id}" style="background:none; border:none; color:#991b1b; font-size:13.5px; cursor:pointer;">Remove</button>
          </div>
        `).join("");

        listEl.querySelectorAll("select[data-membership-id]").forEach((sel) => {
          sel.addEventListener("change", async () => {
            try {
              const { error } = await supabaseClient.from("memberships").update({ role: sel.value }).eq("id", sel.dataset.membershipId);
              if (error) throw error;
              showMessage("Role updated.", "success");
            } catch (err) {
              showMessage(err.message || "Couldn't change that role.", "error");
            }
          });
        });
        listEl.querySelectorAll("button[data-msg-user-id]").forEach((btn) => {
          btn.addEventListener("click", () => openComposeTo(btn.dataset.msgUserId, btn.dataset.msgName));
        });
        listEl.querySelectorAll("button[data-remove-membership-id]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (!await pivotConfirm("Remove this person from the club?")) return;
            try {
              const { error } = await supabaseClient.from("memberships").delete().eq("id", btn.dataset.removeMembershipId);
              if (error) throw error;
              loadAdminClubMembers(orgId);
            } catch (err) {
              showMessage(err.message || "Couldn't remove that member.", "error");
            }
          });
        });
      };

      renderMembers(data || []);
      content.querySelector(".admin-member-search").addEventListener("input", (e) => {
        const q = e.target.value.trim().toLowerCase();
        renderMembers((data || []).filter((m) => ((m.profiles && m.profiles.full_name) || "").toLowerCase().includes(q)));
      });
    } catch (err) {
      content.innerHTML = `<p style="font-size:14px; color:#991b1b;">Couldn't load members: ${escapeHtml(err.message || String(err))}</p>`;
    }
  }

  // ============================================================================
  // 9. CLUB LOGO
  // Shows the logo, or nothing if the club has none.
  // ============================================================================

  // Essaie de charger le logo du club -- si aucun n'a été mis en ligne,
  // l'image échoue silencieusement et reste cachée (pas d'erreur affichée).
  function loadOrgLogo(orgId, orgName) {
    const url = `${SUPABASE_URL}/storage/v1/object/public/logos/${orgId}/logo.png?t=${Date.now()}`;
    els.orgLogoBig.onload = () => { els.orgLogoBig.style.display = "inline-block"; };
    els.orgLogoBig.onerror = () => { els.orgLogoBig.style.display = "none"; };
    els.orgLogoBig.src = url;
  }

  // -----------------------------------------------------------------------
  // Petite fenêtre entre le logo et le nom du club : les demandes en
  // attente pour rejoindre une association de clubes (le cercle
  // "communauté"). Deux publics différents pour la même fenêtre :
  //   - le contrôleur de la plateforme voit TOUTES les demandes en
  //     attente, avec Approve/Reject ;
  //   - un club normal voit juste le statut de SA propre demande.
  // -----------------------------------------------------------------------
  // Le nom d'un club ou d'une association est choisi par SON admin --
  // texte écrit par quelqu'un d'autre. Sans l'échapper, un club pourrait
  // y mettre du HTML/JS qui s'exécuterait chez toi ou chez n'importe qui
  // d'autre en attente de validation.
  function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ============================================================================
  // 10. BELL: REQUESTS
  // Association requests waiting for a decision.
  // ============================================================================

  async function loadPendingRequestsWidget() {
    if (canValidateAssociations) {
      const { data, error } = await supabaseClient
        .from("club_association_members")
        .select("association_id, organization_id, created_at, message, club_associations(name), organizations(name)")
        .eq("status", "pending");
      if (error) { console.error("loadPendingRequestsWidget error:", error); return; }
      const rows = data || [];
      if (rows.length === 0) { els.assocWidget.style.display = "none"; els.assocBtn.classList.remove("icon-btn-pending"); return; }
      els.assocWidget.style.display = "inline-block";
      els.assocCount.textContent = rows.length;
      els.assocCount.style.display = "flex";
      // Dani 2026-09-17 (ronda30-feature): más allá del numerito, el propio
      // botón se marca "icon-btn-pending" (anillo pulsante en var(--accent))
      // mientras haya algo pendiente, y se avisa con un toast si hay
      // solicitudes que este admin todavía no vio en esta carga de página.
      els.assocBtn.classList.add("icon-btn-pending");
      const newRows = rows.filter((r) => !seenPendingRequestKeys.has(`${r.association_id}:${r.organization_id}`));
      if (newRows.length > 0) showPendingRequestToast(newRows.length);
      rows.forEach((r) => seenPendingRequestKeys.add(`${r.association_id}:${r.organization_id}`));
      els.assocPanel.innerHTML = `<div style="font-weight:600; margin-bottom:8px;">Pending association requests</div>` + rows.map((r) => `
        <div style="padding:8px 0; border-bottom:1px solid var(--line);">
          <div><strong>${escapeHtml((r.organizations && r.organizations.name) || "—")}</strong> wants to join <strong>${escapeHtml((r.club_associations && r.club_associations.name) || "—")}</strong></div>
          ${r.message ? `<div style="font-size:14px; color:var(--muted); font-style:italic; margin-top:4px;">"${escapeHtml(r.message)}"</div>` : ""}
          <div style="margin-top:6px; display:flex; gap:6px;">
            <button class="btn btn-approve assoc-approve-btn" data-assoc="${r.association_id}" data-org="${r.organization_id}" style="padding:4px 10px; font-size:13.5px;">Approve</button>
            <button class="btn btn-reject assoc-reject-btn" data-assoc="${r.association_id}" data-org="${r.organization_id}" style="padding:4px 10px; font-size:13.5px;">Reject</button>
          </div>
        </div>
      `).join("");
      els.assocPanel.querySelectorAll(".assoc-approve-btn").forEach((btn) => btn.addEventListener("click", () => decideAssociationRequest(btn.dataset.assoc, btn.dataset.org, "approved")));
      els.assocPanel.querySelectorAll(".assoc-reject-btn").forEach((btn) => btn.addEventListener("click", () => decideAssociationRequest(btn.dataset.assoc, btn.dataset.org, "rejected")));
    } else {
      const { data, error } = await supabaseClient
        .from("club_association_members")
        .select("status, club_associations(name)")
        .eq("organization_id", currentOrgId)
        .eq("status", "pending");
      if (error) { console.error("loadPendingRequestsWidget error:", error); return; }
      const rows = data || [];
      if (rows.length === 0) { els.assocWidget.style.display = "none"; return; }
      els.assocWidget.style.display = "inline-block";
      els.assocCount.textContent = rows.length;
      els.assocCount.style.display = "flex";
      els.assocPanel.innerHTML = `<div style="font-weight:600; margin-bottom:8px;">Your requests</div>` + rows.map((r) => `
        <div style="padding:8px 0; border-bottom:1px solid var(--line);">⏳ Waiting for approval to join <strong>${escapeHtml((r.club_associations && r.club_associations.name) || "—")}</strong></div>
      `).join("");
    }
  }

  // ============================================================================
  // 11. ORGANISATION CHART
  // Who runs the club and each team. Loaded when it is opened.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Organigrama del equipo, también en el Dashboard (Dani, 2026-09-16:
  // "una cosa en dashboard que deberia de aparecer es el organigrama de
  // tu equipo") -- misma consulta y mismo criterio que la tarjeta ya
  // existente en Settings (de solo lectura, colapsada por defecto, carga
  // solo la primera vez que se abre). Se deja duplicada a propósito en
  // vez de compartir código entre las dos páginas -- son dos ficheros
  // independientes sin un módulo común para esto todavía.
  // -----------------------------------------------------------------------
  let dashOrgChartLoaded = false;
  function initDashOrgChart() {
    const details = document.getElementById("dash-org-chart-details");
    if (!details) return;
    details.open = false;
    dashOrgChartLoaded = false;
    details.addEventListener("toggle", () => {
      if (details.open && !dashOrgChartLoaded) { dashOrgChartLoaded = true; loadDashOrgChart(); }
    });
  }

  async function loadDashOrgChart() {
    const list = document.getElementById("dash-org-chart-list");
    list.innerHTML = '<p style="margin:0; color:var(--muted); font-size:13.5px;">Loading…</p>';
    const scopeNotice = document.getElementById("dash-org-chart-scope-notice");
    if (scopeNotice) {
      scopeNotice.textContent = myTeamSeason
        ? `Showing ${myTeamName} — ${myTeamSeason}'s own staff, plus anyone who directs the whole club.`
        : "";
      scopeNotice.style.display = myTeamSeason ? "block" : "none";
    }
    const { data, error } = await supabaseClient
      .from("memberships")
      .select("user_id, role, team_season, team_name, team_category, team_gender, profiles(full_name)")
      .eq("organization_id", currentOrgId)
      .eq("status", "active");
    if (error) { console.error("loadDashOrgChart error:", error); list.innerHTML = '<p style="margin:0; color:var(--muted); font-size:13.5px;">Couldn\'t load this right now.</p>'; return; }
    const rows = (data || []).filter((m) =>
      !myTeamSeason || !m.team_season || (m.team_season === myTeamSeason && m.team_name === myTeamName)
    );
    if (rows.length === 0) { list.innerHTML = '<p style="margin:0; color:var(--muted); font-size:13.5px;">Nobody to show yet.</p>'; return; }
    // Dani 2026-09-29 (captura con "DOT" apareciendo dos veces, ambas
    // diciendo solo "COACH" sin nada que las distinga): desde que una
    // persona puede tener varias filas de membership para el mismo club
    // (una por equipo del que es coach, step81), esta lista podía enseñar
    // el mismo nombre repetido sin decir de qué equipo era cada fila --
    // parecía un fallo, no equipos distintos. Se agrupa por persona
    // (user_id) y se enseña, junto al rol, la lista de equipos de los que
    // es coach (p. ej. "Coach · U8, U10") en vez de una fila por equipo.
    //
    // Dani 2026-09-29 (segunda vuelta, captura con "COACH · DEL BASKET
    // SAINT SULPICE" -- el nombre del club, no un equipo real): "scope"
    // usaba team_name a secas, pero team_name es el nombre GENÉRICO del
    // equipo (step53) -- lo que de verdad distingue dos equipos con el
    // mismo nombre es la categoría/género (step85, membershipScopeLabel
    // más abajo). Si no hay categoría, se sigue cayendo en team_name (o
    // "whole club") -- mismo comportamiento de antes para quien no la usa.
    const byPerson = new Map();
    rows.forEach((m) => {
      const key = m.user_id || ((m.profiles && m.profiles.full_name) || "?");
      if (!byPerson.has(key)) byPerson.set(key, { name: (m.profiles && m.profiles.full_name) || "Someone", isAdmin: false, scopes: new Set() });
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
  // 12. APPROVE OR REJECT AN ASSOCIATION
  // Saves the decision and refreshes the bell.
  // ============================================================================

  async function decideAssociationRequest(associationId, organizationId, decision) {
    const { data: userData } = await supabaseClient.auth.getUser();
    const userId = userData && userData.user && userData.user.id;
    const { error: memberErr } = await supabaseClient
      .from("club_association_members")
      .update({ status: decision, decided_at: new Date().toISOString(), decided_by: userId })
      .eq("association_id", associationId).eq("organization_id", organizationId);
    if (memberErr) { showMessage(memberErr.message, "error"); return; }
    if (decision === "approved") {
      // La première approbation rend l'association elle-même réelle
      // (si elle était encore "pending") -- les suivantes n'ont plus
      // besoin de retoucher club_associations.
      await supabaseClient.from("club_associations").update({ status: "approved", decided_at: new Date().toISOString(), decided_by: userId }).eq("id", associationId).eq("status", "pending");
    }
    showMessage(decision === "approved" ? "Association request approved." : "Association request rejected.", "success");
    await loadPendingRequestsWidget();
  }

  els.assocBtn.addEventListener("click", () => {
    els.assocPanel.style.display = els.assocPanel.style.display === "none" ? "block" : "none";
  });
  document.addEventListener("click", (e) => {
    if (!e.composedPath().includes(els.assocWidget)) els.assocPanel.style.display = "none";
  });

  // ============================================================================
  // 13. MESSAGES
  // List of conversations, one conversation, and the forms to write to a person or to PlayPivot
  // support.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Messagerie directe -- une petite fenêtre, comme la cloche des
  // associations. La liste montre une ligne par conversation (l'autre
  // personne), la plus récente en premier ; cliquer dessus ouvre le fil
  // complet avec une réponse rapide.
  // -----------------------------------------------------------------------
  let openConversationWith = null;

  async function loadMessagesWidget() {
    const { data, error } = await supabaseClient
      .from("messages")
      .select("id, sender_id, recipient_id, body, created_at, read_at, sender:sender_id(full_name), recipient:recipient_id(full_name)")
      .or(`sender_id.eq.${currentUserId},recipient_id.eq.${currentUserId}`)
      .order("created_at", { ascending: false });
    if (error) { console.error("loadMessagesWidget error:", error); return; }

    const unread = (data || []).filter((m) => m.recipient_id === currentUserId && !m.read_at).length;
    els.msgCount.textContent = unread > 0 ? unread : "";
    els.msgCount.style.display = unread > 0 ? "flex" : "none";

    // Regroupe par "autre personne" -- on ne garde que le message le plus
    // récent de chaque conversation pour la liste.
    const byPerson = {};
    (data || []).forEach((m) => {
      const otherId = m.sender_id === currentUserId ? m.recipient_id : m.sender_id;
      const otherName = (m.sender_id === currentUserId ? m.recipient : m.sender)?.full_name || "Someone";
      if (!byPerson[otherId]) byPerson[otherId] = { otherId, otherName, latest: m, unread: 0 };
      if (m.recipient_id === currentUserId && !m.read_at) byPerson[otherId].unread++;
    });
    renderMessagesPanel(Object.values(byPerson));
  }

  function renderMessagesPanel(conversations) {
    if (openConversationWith) { renderThread(openConversationWith); return; }
    let html = `<div style="font-weight:600; margin-bottom:8px;">Messages</div>
      <button id="new-message-btn" class="nav-btn" style="width:100%; margin-bottom:6px;">+ New message</button>
      <button id="new-message-support-btn" style="width:100%; margin-bottom:10px; background:none; border:none; color:var(--accent-deep); font-size:13.5px; cursor:pointer; padding:2px 0;">✉️ Message the PlayPivot team</button>`;
    if (conversations.length === 0) {
      html += `<p class="hint" style="margin:0;">No messages yet.</p>`;
    } else {
      html += conversations.sort((a, b) => new Date(b.latest.created_at) - new Date(a.latest.created_at)).map((c) => `
        <div class="conv-row" data-other="${c.otherId}" style="padding:8px 0; border-bottom:1px solid var(--line); cursor:pointer;">
          <div style="display:flex; justify-content:space-between;">
            <strong>${escapeHtml(c.otherName)}</strong>
            ${c.unread > 0 ? `<span style="background:var(--accent); color:#fff; border-radius:100px; font-size:12.5px; padding:1px 7px;">${c.unread}</span>` : ""}
          </div>
          <div style="font-size:14px; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(c.latest.body)}</div>
        </div>
      `).join("");
    }
    els.msgPanel.innerHTML = html;
    els.msgPanel.querySelectorAll(".conv-row").forEach((row) => row.addEventListener("click", () => { openConversationWith = row.dataset.other; loadMessagesWidget(); }));
    document.getElementById("new-message-btn").addEventListener("click", showComposeNew);
    document.getElementById("new-message-support-btn").addEventListener("click", showComposeToSupport);
  }

  async function renderThread(otherId) {
    const { data, error } = await supabaseClient
      .from("messages")
      .select("id, sender_id, recipient_id, body, created_at, read_at, sender:sender_id(full_name), recipient:recipient_id(full_name)")
      .or(`and(sender_id.eq.${currentUserId},recipient_id.eq.${otherId}),and(sender_id.eq.${otherId},recipient_id.eq.${currentUserId})`)
      .order("created_at", { ascending: true });
    if (error) { console.error("renderThread error:", error); return; }

    // Marque comme lus les messages reçus dans ce fil.
    const unreadIds = (data || []).filter((m) => m.recipient_id === currentUserId && !m.read_at).map((m) => m.id);
    if (unreadIds.length > 0) {
      await supabaseClient.from("messages").update({ read_at: new Date().toISOString() }).in("id", unreadIds);
    }

    // Dani, test funcional ronda 30 (hallazgo BAJO, duplicado en
    // sidebar-widgets.js): esto solo miraba el PRIMER mensaje del hilo,
    // y solo sacaba el nombre si ese primer mensaje lo había mandado la
    // OTRA persona -- si el hilo lo empezaste tú, caía siempre en
    // "Conversation", aunque la otra persona ya hubiera respondido
    // después. Mismo truco que ya usa loadMessagesWidget() más arriba
    // para la lista de conversaciones: cada fila trae tanto el nombre
    // de quien envía como el de quien recibe, así que cualquier mensaje
    // del hilo (el primero o no) alcanza para saber el nombre de la
    // otra persona -- sin depender de quién escribió primero.
    const firstMsg = data && data[0];
    const otherName = (firstMsg && (firstMsg.sender_id === currentUserId ? firstMsg.recipient : firstMsg.sender)?.full_name) || "Conversation";
    els.msgPanel.innerHTML = `
      <button id="back-to-inbox-btn" style="background:none; border:none; color:var(--muted); font-size:14px; cursor:pointer; padding:0 0 8px;">&larr; Back</button>
      <div style="font-weight:600; margin-bottom:8px;">${escapeHtml(otherName)}</div>
      <div id="thread-messages" style="max-height:220px; overflow-y:auto; margin-bottom:10px;">
        ${(data || []).map((m) => `
          <div style="margin-bottom:8px; text-align:${m.sender_id === currentUserId ? "right" : "left"};">
            <div style="display:inline-block; max-width:80%; background:${m.sender_id === currentUserId ? "var(--accent-tint)" : "var(--paper)"}; border-radius:8px; padding:6px 10px; font-size:14px;">${escapeHtml(m.body)}</div>
          </div>
        `).join("")}
      </div>
      <div style="display:flex; gap:6px;">
        <input id="reply-input" type="text" placeholder="Write a reply…" style="flex:1; padding:6px 8px; border:1px solid var(--line); border-radius:6px; font-size:14.5px;" />
        <button id="reply-send-btn" class="nav-btn">Send</button>
      </div>
    `;
    document.getElementById("thread-messages").scrollTop = document.getElementById("thread-messages").scrollHeight;
    document.getElementById("back-to-inbox-btn").addEventListener("click", () => { openConversationWith = null; loadMessagesWidget(); });
    const send = async () => {
      const input = document.getElementById("reply-input");
      const body = input.value.trim();
      if (!body) return;
      const { error: sendErr } = await supabaseClient.from("messages").insert({ sender_id: currentUserId, recipient_id: otherId, body });
      if (sendErr) { showMessage(sendErr.message, "error"); return; }
      input.value = "";
      await loadMessagesWidget();
    };
    document.getElementById("reply-send-btn").addEventListener("click", send);
    document.getElementById("reply-input").addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
  }

  async function showComposeNew() {
    els.msgPanel.innerHTML = `
      <button id="back-to-inbox-btn" style="background:none; border:none; color:var(--muted); font-size:14px; cursor:pointer; padding:0 0 8px;">&larr; Back</button>
      <div style="font-weight:600; margin-bottom:8px;">New message</div>
      <p class="hint" style="margin:0 0 8px;">Loading who you can message…</p>
    `;
    document.getElementById("back-to-inbox-btn").addEventListener("click", () => loadMessagesWidget());

    // Une liste plutôt qu'un champ email libre -- personne ne connaît
    // l'email exact d'un coéquipier par cœur, et deviner ne marche pas
    // puisque l'envoi est bloqué si le compte n'existe pas ou n'est pas
    // autorisé (club en commun, ou admin plateforme).
    //
    // Pour le platform admin : TOUT LE MONDE, sur tous les clubs -- pas
    // seulement les clubs où lui-même a une adhésion active. Il gère déjà
    // tous les clubes depuis Admin general (Manage, Delete data...), donc
    // limiter juste la messagerie à ses propres clubes n'avait pas de
    // sens -- c'est justement l'accès le moins risqué de tous ceux qu'il
    // a déjà.
    let teammates = [];
    if (isPlatformController) {
      const { data } = await supabaseClient
        .from("memberships")
        .select("user_id, profiles(full_name), organizations(name)")
        .eq("status", "active")
        .neq("user_id", currentUserId);
      const seen = new Set();
      teammates = (data || []).filter((m) => {
        if (!m.profiles || seen.has(m.user_id)) return false;
        seen.add(m.user_id);
        return true;
      });
    } else {
      // Coéquipiers de TOUS tes clubs, pas juste celui actif dans le
      // sélecteur -- sinon un coéquipier d'un autre de tes clubs
      // n'apparaissait jamais, même s'il t'est parfaitement possible de
      // lui écrire.
      const { data: myOrgs } = await supabaseClient
        .from("memberships")
        .select("organization_id")
        .eq("user_id", currentUserId)
        .eq("status", "active");
      const myOrgIds = [...new Set((myOrgs || []).map((m) => m.organization_id))];

      if (myOrgIds.length > 0) {
        const { data } = await supabaseClient
          .from("memberships")
          .select("user_id, profiles(full_name), organizations(name)")
          .in("organization_id", myOrgIds)
          .eq("status", "active")
          .neq("user_id", currentUserId);
        // La même personne peut être coéquipière dans plus d'un club --
        // une seule ligne par personne suffit pour écrire un message.
        const seen = new Set();
        teammates = (data || []).filter((m) => {
          if (!m.profiles || seen.has(m.user_id)) return false;
          seen.add(m.user_id);
          return true;
        });
      }
    }
    const { data: adminsRaw } = await supabaseClient.rpc("get_platform_admin_contact");
    const admins = (adminsRaw || []).filter((a) => a.id !== currentUserId);

    // Une seule liste plate, plutôt que des groupes -- pas de vraie
    // notion d'équipe par personne dans la base pour l'instant (voir
    // discussion avec Daniel), donc pas de regroupement fictif.
    const people = [
      ...teammates.map((m) => ({ id: m.user_id, name: m.profiles.full_name || "Teammate" })),
      ...(admins.map((a) => ({ id: a.id, name: a.full_name || "PlayPivot support" }))),
    ];

    if (people.length === 0) {
      els.msgPanel.innerHTML = `
        <button id="back-to-inbox-btn" style="background:none; border:none; color:var(--muted); font-size:14px; cursor:pointer; padding:0 0 8px;">&larr; Back</button>
        <div style="font-weight:600; margin-bottom:8px;">New message</div>
        <p class="hint" style="margin:0;">No one to message yet — join a club to message teammates.</p>
      `;
      document.getElementById("back-to-inbox-btn").addEventListener("click", () => loadMessagesWidget());
      return;
    }

    els.msgPanel.innerHTML = `
      <button id="back-to-inbox-btn" style="background:none; border:none; color:var(--muted); font-size:14px; cursor:pointer; padding:0 0 8px;">&larr; Back</button>
      <div style="font-weight:600; margin-bottom:8px;">New message — who to?</div>
      <div id="new-msg-people-list" style="max-height:220px; overflow-y:auto; margin-bottom:6px;">
        ${people.map((p) => `<div class="new-msg-person-row" data-person-id="${p.id}" data-person-name="${escapeHtml(p.name)}" style="padding:8px 4px; border-bottom:1px solid var(--line); cursor:pointer;">${escapeHtml(p.name)}</div>`).join("")}
      </div>
    `;
    document.getElementById("back-to-inbox-btn").addEventListener("click", () => loadMessagesWidget());
    els.msgPanel.querySelectorAll(".new-msg-person-row").forEach((row) => {
      row.addEventListener("click", () => showComposeToPerson(row.dataset.personId, row.dataset.personName));
    });
  }

  function showComposeToPerson(recipientId, recipientName) {
    els.msgPanel.innerHTML = `
      <button id="back-to-new-msg-btn" style="background:none; border:none; color:var(--muted); font-size:14px; cursor:pointer; padding:0 0 8px;">&larr; Back</button>
      <div style="font-weight:600; margin-bottom:8px;">To: ${escapeHtml(recipientName)}</div>
      <textarea id="new-msg-body" rows="3" placeholder="Your message…" style="width:100%; padding:6px 8px; border:1px solid var(--line); border-radius:6px; font-size:14.5px; margin-bottom:6px;"></textarea>
      <button id="new-msg-send-btn" class="nav-btn" style="width:100%;">Send</button>
    `;
    document.getElementById("back-to-new-msg-btn").addEventListener("click", () => showComposeNew());
    document.getElementById("new-msg-send-btn").addEventListener("click", async () => {
      const body = document.getElementById("new-msg-body").value.trim();
      if (!body) return;
      const { error: sendErr } = await supabaseClient.from("messages").insert({ sender_id: currentUserId, recipient_id: recipientId, body });
      if (sendErr) { showMessage("Couldn't send that — try again in a moment.", "error"); return; }
      openConversationWith = recipientId;
      await loadMessagesWidget();
    });
  }

  async function showComposeToSupport() {
    els.msgPanel.style.display = "block";
    els.msgPanel.innerHTML = `<div class="hint" style="padding:8px 0;">Finding the PlayPivot team…</div>`;
    const { data: adminsRaw, error } = await supabaseClient.rpc("get_platform_admin_contact");
    const admins = (adminsRaw || []).filter((a) => a.id !== currentUserId);
    if (error || admins.length === 0) {
      els.msgPanel.innerHTML = `
        <button id="back-to-inbox-btn" style="background:none; border:none; color:var(--muted); font-size:14px; cursor:pointer; padding:0 0 8px;">&larr; Back</button>
        <div class="hint" style="padding:8px 0;">You're the only PlayPivot admin right now — there's no one else here to message. (Other coaches using "Contact us" will reach you fine.)</div>
      `;
      document.getElementById("back-to-inbox-btn").addEventListener("click", () => loadMessagesWidget());
      return;
    }
    const recipient = admins[0]; // en pratique il n'y en a qu'un ou deux -- le premier suffit
    els.msgPanel.innerHTML = `
      <button id="back-to-inbox-btn" style="background:none; border:none; color:var(--muted); font-size:14px; cursor:pointer; padding:0 0 8px;">&larr; Back</button>
      <div style="font-weight:600; margin-bottom:4px;">Message the PlayPivot team</div>
      <p class="hint" style="margin:0 0 8px;">Straight to ${escapeHtml(recipient.full_name || "the PlayPivot admin")} — bug report, question, anything. Sent as ${escapeHtml(document.getElementById("sidebar-user-name").textContent || "you")} — they'll see it's from you.</p>
      <textarea id="new-msg-body" rows="4" placeholder="What's up?" style="width:100%; padding:6px 8px; border:1px solid var(--line); border-radius:6px; font-size:14.5px; margin-bottom:6px; font-family:inherit;"></textarea>
      <button id="new-msg-send-btn" class="nav-btn" style="width:100%;">Send</button>
    `;
    document.getElementById("back-to-inbox-btn").addEventListener("click", () => loadMessagesWidget());
    document.getElementById("new-msg-send-btn").addEventListener("click", async () => {
      const body = document.getElementById("new-msg-body").value.trim();
      if (!body) return;
      const { error: sendErr } = await supabaseClient.from("messages").insert({ sender_id: currentUserId, recipient_id: recipient.id, body });
      if (sendErr) { showMessage("Couldn't send that — try again in a moment.", "error"); return; }
      openConversationWith = recipient.id;
      await loadMessagesWidget();
    });
  }
  document.getElementById("contact-support-btn").addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    showComposeToSupport();
  });
  // El link "Help" del menú lateral ahora es una navegación normal a
  // help.html (el mini-menú de ayuda), así que ya no necesita su propio
  // listener aquí -- "Contact us" sigue disponible aparte, en contact-support-btn.

  els.msgBtn.addEventListener("click", () => {
    const opening = els.msgPanel.style.display === "none";
    els.msgPanel.style.display = opening ? "block" : "none";
    if (opening) loadMessagesWidget();
  });
  document.addEventListener("click", (e) => {
    if (!e.composedPath().includes(els.msgWidget)) els.msgPanel.style.display = "none";
  });

  // ============================================================================
  // 14. NO CLUB YET
  // The screen for people without a club; if they already asked to join, it says who has to approve
  // them.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Pas encore dans un club actif : proposer d'en rejoindre un directement
  // ici, plutôt que de laisser un message sans suite.
  // -----------------------------------------------------------------------
  function showJoinPrompt() {
    const wrap = document.createElement("div");
    wrap.style.marginTop = "10px";

    const openBtn = document.createElement("button");
    openBtn.className = "nav-btn";
    openBtn.textContent = "Request to join a club or association";
    wrap.appendChild(openBtn);

    openBtn.addEventListener("click", () => openJoinClubModal(), { once: true });
    document.getElementById("no-club-gate-extra").appendChild(wrap);
  }

  // -----------------------------------------------------------------------
  // Dani, 2026-09-16, viendo la pantalla "You need a club" con una cuenta
  // que YA había pedido unirse: "aqui deberia de decir que estas
  // esperando a que el entrenador administrador (y el nombre) te valide"
  // -- hasta ahora esta pantalla no distinguía "nunca pediste nada" de
  // "estás esperando aprobación", entre otras cosas porque (ver
  // database/step80_pending_request_visibility.sql) ni siquiera se podía
  // leer la propia fila pendiente. Con ese SQL instalado, aquí se
  // comprueba si hay una solicitud pendiente y, si la hay, se cambia el
  // mensaje de la tarjeta para nombrar el club y a quién se está
  // esperando -- en vez de volver a ofrecer el botón de "pedir unirse"
  // (ya se pidió, pedirlo otra vez no serviría de nada).
  // -----------------------------------------------------------------------
  async function checkPendingRequest() {
    const { data, error } = await supabaseClient
      .from("memberships")
      .select("organization_id, created_at, organizations(name)")
      .eq("user_id", currentUserId)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) { console.error("checkPendingRequest error:", error); return null; }
    return data || null;
  }

  async function renderNoClubGate() {
    const titleEl = document.getElementById("no-club-gate-title");
    const textEl = document.getElementById("no-club-gate-text");
    const extraEl = document.getElementById("no-club-gate-extra");
    extraEl.innerHTML = "";

    const pending = await checkPendingRequest();
    if (!pending) {
      titleEl.textContent = "You need a club to use PlayPivot";
      textEl.textContent = "PlayPivot is built around coaching a real team — create your own club, or ask to join one you already coach for, to unlock the Dashboard and every tool.";
      showJoinPrompt();
      return;
    }

    const orgName = (pending.organizations && pending.organizations.name) || "that club";
    const { data: admins, error: adminsErr } = await supabaseClient
      .from("memberships")
      .select("profiles(full_name)")
      .eq("organization_id", pending.organization_id)
      .eq("role", "admin")
      .eq("status", "active");
    if (adminsErr) console.error("renderNoClubGate (admins) error:", adminsErr);
    const adminNames = (admins || []).map((a) => a.profiles && a.profiles.full_name).filter(Boolean);
    const waitingFor = adminNames.length ? adminNames.join(" or ") : "the club's admin";

    titleEl.textContent = "Waiting for approval";
    textEl.textContent = `Your request to join ${orgName} is waiting for ${waitingFor} to approve it — you'll get access to the Dashboard as soon as they do.`;
    els.clubStatusText.textContent = `Waiting for approval to join ${orgName}`;
  }

  // ============================================================================
  // 15. "JOIN A CLUB" WINDOW
  // Choose club and team, or ask for a new team. The request waits for the club admin.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Pedir unirse a un club — ventana emergente (mismo estilo que
  // promptNewTeam() de team-tree.js), no una caja empotrada: así sirve
  // tanto desde "You need a club" (no-club-gate, arriba) como desde "+
  // Join a club" en el desplegable de cualquier página (org-switcher.js
  // llama a window.pivotOpenJoinClubModal_, ver más abajo) — antes esto
  // último era un prompt() pidiendo el nombre EXACTO del club escrito a
  // mano (Nico, coach nuevo, vía Dani, 2026-09-16: "si no lo escribes
  // exactamente igual te dice que el equipo no existe").
  //
  // Añadido en la misma ronda, a petición de Dani: además del club, un
  // desplegable para elegir el EQUIPO concreto dentro de ese club (p.ej.
  // "Dell" tiene U8 y U10) — o pedir que se cree uno nuevo, si no está en
  // la lista, sujeto a que el admin del club lo apruebe al aceptar la
  // solicitud (ver database/step78_join_team_picker.sql).
  // -----------------------------------------------------------------------
  let joinModalTeamOptions = [];

  // -----------------------------------------------------------------------
  // Dani, 2026-09-17, mandó una captura: al pedir un equipo nuevo dentro de
  // un club donde ya se tiene otra adhesión, el formulario mostraba el
  // texto crudo de Postgres ("duplicate key value violates unique
  // constraint..."). La causa de fondo (la constraint no dejaba tener más
  // de una fila por club, aunque fuera de equipos distintos) se arregló en
  // database/step81_team_scoped_join_request_uniqueness.sql -- con eso
  // instalado, este error de verdad SOLO puede pasar si se pide el MISMO
  // equipo (o el mismo club sin equipo) que ya se tiene o ya se pidió, así
  // que aquí se traduce a un mensaje que se entiende en vez de reenviar el
  // texto de la base de datos tal cual.
  // -----------------------------------------------------------------------
  function friendlyJoinRequestError(err, fallback) {
    if (err && err.code === "23505") {
      return "You already have a membership or a pending request for that team in this club — check with the club's admin, or pick a different team.";
    }
    return (err && err.message) || fallback || "Couldn't send the request.";
  }

  function openJoinClubModal() {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div style="background:var(--card); border-radius:12px; max-width:480px; width:100%; padding:24px 26px; max-height:90vh; overflow-y:auto;">
        <h3 style="margin:0 0 4px; font-size:17px;">Request to join a club</h3>
        <p style="margin:0 0 16px; font-size:12.5px; color:var(--muted);">Pick your club, and your team within it if you know it — the club's admin approves before you get access.</p>
        <label style="display:block; font-size:13px; font-weight:600; color:var(--muted); margin-bottom:6px;">Which club or association?</label>
        <select id="join-org-select" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; margin-bottom:12px; font-size:14px;"><option>Loading…</option></select>
        <label style="display:block; font-size:13px; font-weight:600; color:var(--muted); margin-bottom:6px;">Which team?</label>
        <select id="join-org-team" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; margin-bottom:8px; font-size:14px;"><option value="" disabled selected>Choose your team…</option></select>
        <div id="join-org-team-new" style="display:none; margin-bottom:8px; padding:12px 14px; background:var(--paper); border:1px solid var(--line); border-radius:8px;">
          <label style="display:block; font-size:12.5px; font-weight:600; color:var(--muted); margin-bottom:4px;">Team name</label>
          <input id="join-org-team-new-name" type="text" placeholder="e.g. DEL, Chicago Bulls" style="width:100%; padding:7px 9px; border:1px solid var(--line); border-radius:6px; margin-bottom:8px; font-size:13.5px; box-sizing:border-box;" />
          <label style="display:block; font-size:12.5px; font-weight:600; color:var(--muted); margin-bottom:4px;">Category</label>
          <select id="join-org-team-new-category" style="width:100%; padding:7px 9px; border:1px solid var(--line); border-radius:6px; margin-bottom:8px; font-size:13.5px;"></select>
          <label style="display:block; font-size:12.5px; font-weight:600; color:var(--muted); margin-bottom:4px;">Gender</label>
          <select id="join-org-team-new-gender" style="width:100%; padding:7px 9px; border:1px solid var(--line); border-radius:6px; margin-bottom:8px; font-size:13.5px;"></select>
          <label style="display:block; font-size:12.5px; font-weight:600; color:var(--muted); margin-bottom:4px;">Season</label>
          <select id="join-org-team-new-season" style="width:100%; padding:7px 9px; border:1px solid var(--line); border-radius:6px; font-size:13.5px;"></select>
        </div>
        <label style="display:block; font-size:13px; font-weight:600; color:var(--muted); margin-bottom:6px;">Message to the admin (optional)</label>
        <textarea id="join-org-message" rows="2" placeholder="e.g. Hi, I'm the new U16 coach…" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; margin-bottom:4px; font-family:inherit; font-size:14.5px; box-sizing:border-box;"></textarea>
        <p id="join-org-error" style="display:none; margin:8px 0 0; font-size:12.5px; color:#991b1b;"></p>
        <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:16px;">
          <button id="join-org-cancel-btn" style="padding:9px 16px; border-radius:6px; font-size:13.5px; font-weight:600; border:1px solid var(--line); background:none; color:var(--ink); cursor:pointer;">Cancel</button>
          <button id="join-org-btn" class="nav-btn" style="padding:9px 16px;">Send request</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    overlay.querySelector("#join-org-cancel-btn").addEventListener("click", close);

    const orgSelect = overlay.querySelector("#join-org-select");
    const teamSelect = overlay.querySelector("#join-org-team");
    const teamNewBox = overlay.querySelector("#join-org-team-new");
    const teamNewCategory = overlay.querySelector("#join-org-team-new-category");
    const teamNewGender = overlay.querySelector("#join-org-team-new-gender");
    const teamNewSeason = overlay.querySelector("#join-org-team-new-season");
    teamNewCategory.innerHTML = TEAM_CATEGORY_OPTIONS.map((c) => `<option value="${c}">${c || "No category"}</option>`).join("");
    teamNewGender.innerHTML = TEAM_GENDER_OPTIONS.map((g) => `<option value="${g}">${g}</option>`).join("");
    const { seasons, current } = guessSeasonOptions();
    teamNewSeason.innerHTML = seasons.map((s) => `<option value="${s}" ${s === current ? "selected" : ""}>${s}${s === current ? " (current)" : ""}</option>`).join("");

    // Dani, 2026-09-16: "no es justamente el rol del administrador"
    // decidir quién ve el club entero -- se quita "Whole club" de este
    // desplegable (quien pide unirse ya no puede autoconcederse ese
    // alcance) y se exige elegir un equipo concreto o pedir uno nuevo.
    // Settings → Members ya deja a un admin poner a alguien a "Whole
    // club" después, con pleno conocimiento de causa -- ese control no
    // se toca, solo se quita del formulario de auto-solicitud.
    async function loadTeamsForOrg(orgId) {
      teamSelect.innerHTML = '<option value="" disabled selected>Choose your team…</option>';
      teamNewBox.style.display = "none";
      if (!orgId) return;
      const { data, error } = await supabaseClient.from("teams").select("season, team, team_category, team_gender").eq("organization_id", orgId).order("team");
      joinModalTeamOptions = error ? [] : (data || []);
      const label = (t) => {
        const bits = [t.team_category, t.team_gender].filter(Boolean).join(" · ");
        return (bits ? `${t.team} — ${bits}` : t.team) + ` (${t.season})`;
      };
      teamSelect.innerHTML =
        '<option value="" disabled selected>Choose your team…</option>' +
        joinModalTeamOptions.map((t, i) => `<option value="${i}">${escapeHtml(label(t))}</option>`).join("") +
        '<option value="__new__">+ My team isn\'t listed — request a new one</option>';
    }

    orgSelect.innerHTML = "<option>Loading…</option>";
    supabaseClient.from("organizations").select("id, name").eq("is_active", true).order("name").then(({ data: orgs, error }) => {
      if (error) console.error("openJoinClubModal error:", error);
      orgSelect.innerHTML = (orgs || []).map((o) => `<option value="${o.id}">${escapeHtml(o.name)}</option>`).join("");
      loadTeamsForOrg(orgSelect.value);
    });

    orgSelect.addEventListener("change", () => loadTeamsForOrg(orgSelect.value));
    teamSelect.addEventListener("change", () => { teamNewBox.style.display = teamSelect.value === "__new__" ? "block" : "none"; });

    overlay.querySelector("#join-org-btn").addEventListener("click", async () => {
      const orgId = orgSelect.value;
      const errorEl = overlay.querySelector("#join-org-error");
      if (!orgId) { errorEl.textContent = "Pick a club first."; errorEl.style.display = "block"; return; }
      // Fix (Dani, 2026-09-16): faltaba user_id -- la policy de INSERT
      // (step55) exige user_id = auth.uid(), así que sin esto Postgres
      // rechazaba SIEMPRE la fila con "new row violates row-level
      // security policy" y la solicitud nunca llegaba a crearse (por
      // eso el admin no veía nada que aprobar).
      const row = { organization_id: orgId, user_id: currentUserId, role: "coach", status: "pending", join_message: overlay.querySelector("#join-org-message").value.trim() || null };
      if (teamSelect.value === "__new__") {
        const name = teamNewBox.querySelector("#join-org-team-new-name").value.trim();
        if (!name) { errorEl.textContent = "Team name can't be empty."; errorEl.style.display = "block"; return; }
        row.team_name = name;
        row.team_season = teamNewSeason.value;
        row.requested_team_category = teamNewCategory.value || null;
        row.requested_team_gender = teamNewGender.value || null;
        row.requested_team_is_new = true;
      } else if (teamSelect.value !== "") {
        const t = joinModalTeamOptions[parseInt(teamSelect.value, 10)];
        if (t) { row.team_name = t.team; row.team_season = t.season; }
      } else {
        errorEl.textContent = "Pick your team, or request a new one.";
        errorEl.style.display = "block";
        return;
      }
      try {
        const { error } = await supabaseClient.from("memberships").insert(row);
        if (error) throw error;
        showMessage("Request sent — the admin needs to approve it.", "success");
        close();
      } catch (err) {
        errorEl.textContent = friendlyJoinRequestError(err);
        errorEl.style.display = "block";
      }
    });
  }
  window.pivotOpenJoinClubModal_ = openJoinClubModal;

  // ============================================================================
  // 16. FINISHING THE SIGN-UP
  // Creates the club or sends the join request chosen on the login page, and records the accepted
  // terms.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Terminer une création/demande de club restée en attente (voir login.html)
  // -----------------------------------------------------------------------
  async function performClubAction(action) {
    if (action.type === "create") {
      const { error } = await supabaseClient.from("organizations").insert({ name: action.clubName });
      if (error) throw error;
      return `Club "${action.clubName}" created — you're its admin.`;
    } else {
      // Seguridad (Stefano, 2026-09-16): el role que llegaba aquí venía
      // de un desplegable en login.html que ya no existe -- de todas
      // formas la policy de INSERT solo permite role='coach' para una
      // solicitud propia (step55), así que se fija aquí también, sin
      // depender de lo que mande el formulario.
      //
      // Equipo (Nico, vía Dani, 2026-09-16): si en login.html se eligió
      // un equipo ya existente, action.teamName/teamSeason ya vienen
      // resueltos -- si se pidió uno nuevo, además llegan
      // teamCategory/teamGender e teamIsNew=true, guardados aparte para
      // que el admin decida al aprobar (ver step78_join_team_picker.sql).
      // Fix (Dani, 2026-09-16): mismo fallo que en openJoinClubModal() --
      // faltaba user_id, la policy de INSERT (step55) lo exige y sin él
      // la fila nunca se creaba (error RLS, visible al usuario que pedía
      // unirse, e invisible para el admin porque no había fila que ver).
      const row = { organization_id: action.orgId, user_id: currentUserId, role: "coach", status: "pending" };
      if (action.teamName) { row.team_season = action.teamSeason; row.team_name = action.teamName; }
      if (action.teamIsNew) {
        row.requested_team_category = action.teamCategory || null;
        row.requested_team_gender = action.teamGender || null;
        row.requested_team_is_new = true;
      }
      const { error } = await supabaseClient.from("memberships").insert(row);
      if (error) throw error;
      return "Your request to join has been sent — the admin needs to approve it.";
    }
  }

  async function completePendingClubAction() {
    const saved = localStorage.getItem("pivot_pending_club_action");
    if (!saved) return false;
    localStorage.removeItem("pivot_pending_club_action");
    try {
      showMessage(await performClubAction(JSON.parse(saved)), "success");
      return true;
    } catch (err) {
      showMessage(friendlyJoinRequestError(err, "Couldn't finish setting up your club."), "error");
      return false;
    }
  }

  async function completePendingTermsAccept(userId) {
    const version = localStorage.getItem("pivot_pending_terms_accept");
    if (!version) return;
    localStorage.removeItem("pivot_pending_terms_accept");
    try {
      // Seguridad (Stefano, 2026-09-16, LOW-9): esto vivía como dos
      // escrituras directas del cliente (terms_acceptances + profiles),
      // con el propio cliente decidiendo accepted_at -- cualquiera podía
      // fechar hacia atrás su propia aceptación. Ahora una única función
      // RPC hace las dos escrituras y es el SERVIDOR el que pone la
      // fecha (database/step76_terms_acceptance_rpc.sql).
      await supabaseClient.rpc("record_terms_acceptance", { p_version: version });
    } catch (e) { /* pas grave si ça rate -- pas bloquant pour le reste */ }
  }

  // ============================================================================
  // 17. NEW VERSION OF THE TERMS
  // If the user has not accepted the current version, blocks the page until they accept or log out.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Re-aceptación de los términos (Dani 2026-11-18). El documento promete
  // "te pediremos aceptar la nueva versión antes de seguir usando tu cuenta",
  // pero antes la app solo guardaba la aceptación al REGISTRARSE: nadie con
  // cuenta antigua veía nunca la nueva versión. Ahora, al abrir el panel, se
  // mira la última fila de terms_acceptances de esta persona; si no hay o su
  // versión es anterior a TERMS_VERSION, se muestra una pantalla que hay que
  // aceptar (o cerrar sesión). La fecha la sigue poniendo el SERVIDOR
  // (record_terms_acceptance, step76). Limitación conocida: la pantalla vive
  // en el panel; quien entre directo a otra página (roster, match...) sin
  // pasar por el panel no la ve hasta que lo abra. Si la consulta falla, NO
  // se bloquea a nadie (fallo abierto).
  async function ensureCurrentTerms(userId) {
    if (typeof TERMS_VERSION !== "string" || document.getElementById("terms-gate")) return;
    let last = null;
    try {
      const { data, error } = await supabaseClient.from("terms_acceptances").select("terms_version, accepted_at").eq("user_id", userId).order("accepted_at", { ascending: false }).limit(1);
      if (error) return;
      last = data && data[0] ? data[0].terms_version : null;
    } catch (e) { return; }
    if (last && last >= TERMS_VERSION) return;   // versiones = fechas ISO: la comparación de texto basta
    const ov = document.createElement("div");
    ov.id = "terms-gate";
    ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "terms-gate-title");
    ov.style.cssText = "position:fixed;inset:0;z-index:100000;background:rgba(8,0,38,.72);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto;";
    const box = document.createElement("div");
    box.style.cssText = "background:var(--card,#fff);color:var(--ink,#1a1a1a);max-width:560px;width:100%;border-radius:12px;padding:24px 26px;box-shadow:0 12px 40px rgba(0,0,0,.35);max-height:92vh;overflow:auto;";
    const h = document.createElement("h2"); h.id = "terms-gate-title"; h.style.cssText = "margin:0 0 8px;font-size:19px;"; h.textContent = _t("We updated our Terms of Use & Privacy Policy");
    const intro = document.createElement("p"); intro.style.cssText = "font-size:14.5px;margin:0 0 8px;"; intro.textContent = _t("Please review and accept version {v} to keep using PlayPivot. The main changes:", { v: TERMS_VERSION });
    const ul = document.createElement("ul"); ul.style.cssText = "font-size:14px;margin:0 0 12px;padding-left:20px;";
    ["Terms of Use and Privacy Policy are now two clearly separated parts, available in English, French and Spanish.",
     "New: who operates PlayPivot, the providers that hold the data (Supabase, Infomaniak, jsDelivr), transfers abroad, retention, your rights and how to complain.",
     "New: what you license when you share content beyond your club, AI chats and imports (“Fill in with AI”), liability, governing law (Switzerland)."
    ].forEach((t) => { const li = document.createElement("li"); li.style.marginBottom = "6px"; li.textContent = _t(t); ul.appendChild(li); });
    const link = document.createElement("a"); link.href = "../legal/privacy.html"; link.target = "_blank"; link.rel = "noopener noreferrer";
    link.style.cssText = "color:var(--accent-deep,#b85012);font-size:14px;font-weight:600;"; link.textContent = _t("Read the full document");
    const lp = document.createElement("p"); lp.style.margin = "0 0 14px"; lp.appendChild(link);
    const lab = document.createElement("label"); lab.style.cssText = "display:flex;gap:10px;align-items:flex-start;font-size:14px;margin:0 0 6px;cursor:pointer;";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.id = "terms-gate-check"; cb.style.cssText = "margin-top:3px;flex:none;width:auto;";
    const lt = document.createElement("span"); lt.textContent = _t("I have read and accept the Terms of Use and Privacy Policy.");
    lab.appendChild(cb); lab.appendChild(lt);
    const err = document.createElement("div"); err.id = "terms-gate-err"; err.setAttribute("role", "alert"); err.style.cssText = "color:#b42318;font-size:13px;min-height:18px;margin:0 0 8px;";
    const row = document.createElement("div"); row.style.cssText = "display:flex;gap:10px;flex-wrap:wrap;align-items:center;";
    const ok = document.createElement("button"); ok.type = "button"; ok.id = "terms-gate-accept"; ok.className = "btn btn-primary"; ok.textContent = _t("Accept and continue");
    const out = document.createElement("button"); out.type = "button"; out.id = "terms-gate-logout"; out.className = "btn btn-secondary"; out.textContent = _t("Log out instead");
    row.appendChild(ok); row.appendChild(out);
    [h, intro, ul, lp, lab, err, row].forEach((n) => box.appendChild(n));
    ov.appendChild(box); document.body.appendChild(ov);
    ok.addEventListener("click", async () => {
      err.textContent = "";
      if (!cb.checked) { err.textContent = _t("Tick the box to accept."); return; }
      ok.disabled = true;
      try {
        const { error: rpcErr } = await supabaseClient.rpc("record_terms_acceptance", { p_version: TERMS_VERSION });
        if (rpcErr) throw rpcErr;
        ov.remove();
      } catch (e) { ok.disabled = false; err.textContent = _t("Couldn't save your acceptance. Please try again."); }
    });
    out.addEventListener("click", async () => { await supabaseClient.auth.signOut(); window.location.href = "../login/login.html"; });
    cb.focus();
  }

  // ============================================================================
  // 18. PEOPLE WHO WANT TO JOIN MY CLUB
  // Approve gives access to the requested team; Reject only marks the request.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Demandes en attente pour les clubs que je dirige
  // -----------------------------------------------------------------------
  async function loadPendingRequestsForAdmin() {
    const { data: myAdminRows } = await supabaseClient
      .from("memberships").select("organization_id").eq("user_id", currentUserId).eq("role", "admin").eq("status", "active");
    if (!myAdminRows || myAdminRows.length === 0) return;
    const myOrgIds = myAdminRows.map((r) => r.organization_id);

    const { data: requests } = await supabaseClient
      .from("memberships")
      .select("id, role, organization_id, user_id, join_message, team_season, team_name, requested_team_is_new, requested_team_category, requested_team_gender, organizations(name), profiles(full_name)")
      .eq("status", "pending")
      .in("organization_id", myOrgIds);
    if (!requests || requests.length === 0) return;

    els.pendingSection.style.display = "block";
    requests.forEach((req) => {
      const row = document.createElement("div");
      row.className = "request-row";
      const info = document.createElement("div");
      info.className = "request-info";
      const name = document.createElement("strong");
      name.textContent = (req.profiles && req.profiles.full_name) || "Someone";
      const detail = document.createElement("span");
      detail.textContent = `wants to join ${(req.organizations && req.organizations.name) || "your club"} as ${req.role}`;
      info.appendChild(name); info.appendChild(detail);

      // Dani, 2026-09-16: antes "Approve" no dejaba ver qué equipo se
      // había pedido -- se aprobaba a ciegas lo que fuera que la persona
      // hubiera elegido, incluido "todo el club" (ver el mismo cambio en
      // openJoinClubModal). Ahora nadie puede pedir "todo el club" para
      // sí mismo, pero esto también ayuda con solicitudes de antes de
      // este arreglo, o con las que piden un equipo nuevo.
      const teamLine = document.createElement("div");
      teamLine.style.cssText = "font-size:13px; color:var(--muted); margin-top:2px;";
      if (req.requested_team_is_new) {
        const bits = [req.requested_team_category, req.requested_team_gender].filter(Boolean).join(" · ");
        teamLine.textContent = _t('Team: "{team}"{bits} — new team, needs creating', { team: req.team_name, bits: bits ? ` (${bits})` : "" });
      } else if (req.team_name) {
        teamLine.textContent = `Team: ${req.team_name} (${req.team_season || "?"})`;
      } else {
        teamLine.textContent = "Team: whole club (no specific team requested)";
      }
      info.appendChild(teamLine);
      if (req.join_message) {
        const msg = document.createElement("div");
        msg.style.cssText = "font-size:14px; color:var(--muted); font-style:italic; margin-top:4px;";
        msg.textContent = `"${req.join_message}"`;
        info.appendChild(msg);
      }

      const actions = document.createElement("div");
      actions.className = "request-actions";
      const approveBtn = document.createElement("button");
      approveBtn.className = "btn-approve"; approveBtn.textContent = "Approve";
      const rejectBtn = document.createElement("button");
      rejectBtn.className = "btn-reject"; rejectBtn.textContent = "Reject";
      approveBtn.addEventListener("click", () => respondToRequest(req, "active", row));
      rejectBtn.addEventListener("click", () => respondToRequest(req, "rejected", row));
      actions.appendChild(approveBtn); actions.appendChild(rejectBtn);
      row.appendChild(info); row.appendChild(actions);
      els.pendingRequests.appendChild(row);
    });
  }

  async function respondToRequest(req, newStatus, rowEl) {
    try {
      // Dani, 2026-09-29: aprobar antes solo cambiaba el status -- la
      // categoría/género que la persona había pedido (requested_team_category/
      // requested_team_gender, step78) se perdían para siempre, así que el
      // organigrama nunca podía distinguir "U8" de "U10" para nadie que se
      // hubiera unido por este camino. Ahora, al aprobar, se copian a las
      // columnas "de verdad" (team_category/team_gender, step85).
      const update = { status: newStatus };
      if (newStatus === "active") {
        update.team_category = req.requested_team_category || null;
        update.team_gender = req.requested_team_gender || null;
      }
      const { error } = await supabaseClient.from("memberships").update(update).eq("id", req.id);
      if (error) throw error;
      rowEl.remove();
      // Dani 2026-09-17 (ronda30-feature): aprobar aquí debe verse reflejado
      // en "Recent activity" sin recargar la página -- ver el comentario
      // junto a la consulta a "memberships" en loadRecentActivity().
      if (newStatus === "active") loadRecentActivity();
    } catch (err) {
      pivotAlert(err.message || "Couldn't update that request.");
    }
  }

  // ============================================================================
  // 19. NUMBERS OF THE CLUB
  // Players, teams, assessments, exercises, plays and results. Example teams are not counted.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Statistiques simples -- seuls Roster et Suivi existent vraiment pour
  // l'instant, les autres modules restent à "—" tant qu'ils n'existent pas.
  // -----------------------------------------------------------------------
  // ALL_EXAMPLE_TEAMS / EXAMPLE_TEAM_KEYS / isExampleTeam viennent
  // maintenant de example-data.js (fichier partagé).

  async function loadStats() {
    if (!currentOrgId) return;
    const [{ data: playerRows }, { data: teamRows }] = await Promise.all([
      pivotFetchAll((o) => supabaseClient.from("players").select("id, team, season, team_category, team_gender", o).eq("organization_id", currentOrgId)),
      supabaseClient.from("teams").select("season, team, team_category, team_gender").eq("organization_id", currentOrgId),
    ]);
    const realPlayers = (playerRows || []).filter((p) => !isExampleTeam(p.season, p.team));
    els.statPlayers.textContent = realPlayers.length;
    // "Teams" cuenta por team+categoría+género, no solo por team -- un
    // club con DEL (U8 y U10) tiene 2 equipos reales, no 1, igual que en
    // el resto de la app (Match day, Training builder, el propio
    // teamRosterKey de más abajo, etc.).
    // 2026-09-30 (Dani, "porque no aparece el U11F que he creado? porque no
    // tiene jugadores todavia?"): exacto -- antes se contaba solo a partir
    // de `players`, así que un equipo recién creado con "+ New season/team"
    // (existe de verdad en la tabla `teams`, ver roster.html/loadTree) pero
    // todavía sin ningún jugador no sumaba aquí. mergeTeamRows (team-tree.js,
    // ya usado por loadOrgTeamRoster más abajo y por roster.html) junta las
    // dos fuentes sin duplicar, así un equipo vacío cuenta igual que uno con
    // jugadores.
    const realTeamRows = mergeTeamRows(realPlayers, teamRows).filter((r) => !isExampleTeam(r.season, r.team));
    els.statTeams.textContent = new Set(realTeamRows.map((r) => `${r.season}|${teamRosterKey(r.team, r.team_category, r.team_gender)}`)).size;

    const realPlayerIds = new Set(realPlayers.map((p) => p.id));
    const { data: assessmentRows } = await pivotFetchAll((o) => supabaseClient.from("player_assessments").select("id, player_id", o).eq("organization_id", currentOrgId));
    els.statAssessments.textContent = (assessmentRows || []).filter((a) => realPlayerIds.has(a.player_id)).length;

    const { count: exerciseCount } = await supabaseClient
      .from("exercises").select("id", { count: "exact", head: true }).eq("organization_id", currentOrgId);
    els.statExercises.textContent = exerciseCount ?? 0;

    // A petición de Dani (2026-09-15): esto contaba "Playbooks" de Play
    // design (los dosieres/category de las jugadas) bajo la etiqueta
    // "Notebooks" -- una confusión que viene de antes de la ronda 9,
    // cuando ese mismo campo se llamaba "Notebooks" en Play design y se
    // renombró a "Playbook" (ver esa ronda) sin arreglar esta tarjeta.
    // El Notebook DE VERDAD (el de Training builder, tabla "notebooks")
    // nunca se contaba aquí -- por eso mostraba 0 aunque Dani ya tuviera
    // uno creado. Ahora cuenta los notebooks reales del club.
    const { count: notebookCount } = await supabaseClient
      .from("notebooks").select("id", { count: "exact", head: true }).eq("organization_id", currentOrgId);
    els.statNotebooks.textContent = notebookCount ?? 0;

    const { count: playCount } = await supabaseClient
      .from("plays").select("id", { count: "exact", head: true }).eq("organization_id", currentOrgId);
    els.statPlays.textContent = playCount ?? 0;

    const { data: matchRows } = await pivotFetchAll((o) => supabaseClient.from("matches").select("team_score, opponent_score", o).eq("organization_id", currentOrgId));
    if (matchRows) {
      els.statMatches.textContent = matchRows.length;
      els.statWins.textContent = matchRows.filter((m) => m.team_score !== null && m.opponent_score !== null && m.team_score > m.opponent_score).length;
      els.statLosses.textContent = matchRows.filter((m) => m.team_score !== null && m.opponent_score !== null && m.team_score < m.opponent_score).length;
    }
  }

  // ============================================================================
  // 20. CALENDAR: TEAMS AND COLOURS
  // One fixed colour per team, the team filter and the legend.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Calendario -- cada equipo/categoría/género tiene su propio color (de
  // una paleta categórica fija, siempre en el mismo orden), y cada tipo
  // (partido/entreno/evento) su propia forma -- así no se pierde ninguna
  // de las dos lecturas. Filtro para aislar un equipo; leyenda con las
  // dos claves. "Bidireccional" por diseño: no hay ninguna tabla propia
  // de calendario que mantener sincronizada -- lee directamente de
  // matches/trainings/events, así que cualquier partido o entrenamiento
  // creado en Match day / Training builder aparece aquí solo, sin ningún
  // paso extra, y viceversa (borrar uno de esos lo quita de aquí también).
  // -----------------------------------------------------------------------
  const TEAM_PALETTE = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948"];
  const TEAM_COLOR_OTHER = "#898781"; // más de 8 equipos: se agrupan en un gris compartido, no se inventa un 9º tono
  const TEAM_COLOR_NONE = "#898781"; // eventos "club entero" (sin equipo asignado)
  let orgTeamRoster = []; // [{team, category, gender, key, color, label}], orden estable -> color estable
  let calendarTeamFilter = ""; // "" = todos los equipos; si no, la key de un equipo

  function teamRosterKey(team, category, gender) { return `${team}|||${category || ""}|||${gender || ""}`; }

  async function loadOrgTeamRoster() {
    const [{ data: playerRows }, { data: teamRows }] = await Promise.all([
      pivotFetchAll((o) => supabaseClient.from("players").select("season, team, team_category, team_gender", o).eq("organization_id", currentOrgId)),
      supabaseClient.from("teams").select("season, team, team_category, team_gender").eq("organization_id", currentOrgId),
    ]);
    // Se excluyen los equipos de ejemplo (Bulls/Celtics de la demo) --
    // igual que en el resto del Dashboard, no deberían aparecer como
    // opción real para partidos/entrenos de verdad.
    const rows = mergeTeamRows(playerRows, teamRows).filter((r) => !isExampleTeam(r.season, r.team));
    const seen = new Set();
    const combos = [];
    rows.forEach((r) => {
      const key = teamRosterKey(r.team, r.team_category, r.team_gender);
      if (seen.has(key)) return;
      seen.add(key);
      combos.push({ team: r.team, category: r.team_category || "", gender: r.team_gender || "", key });
    });
    // Orden estable (alfabético), independiente de qué eventos existan
    // este mes -- así el color de cada equipo no cambia de un mes a otro.
    combos.sort((a, b) => a.team.localeCompare(b.team) || a.category.localeCompare(b.category) || a.gender.localeCompare(b.gender));
    orgTeamRoster = combos.map((c, i) => ({
      ...c,
      color: i < TEAM_PALETTE.length ? TEAM_PALETTE[i] : TEAM_COLOR_OTHER,
      label: c.team + (c.category || c.gender ? ` (${[c.category, c.gender].filter(Boolean).join(", ")})` : ""),
    }));
  }

  function teamColorFor(team, category, gender) {
    if (!team) return TEAM_COLOR_NONE;
    const found = orgTeamRoster.find((t) => t.key === teamRosterKey(team, category, gender));
    return found ? found.color : TEAM_COLOR_OTHER;
  }

  // -----------------------------------------------------------------------
  // Iconos del calendario -- antes eran formas abstractas (círculo/cuadrado/
  // rombo) de 6-9px para distinguir Match/Training/Event, y el color venía
  // del equipo. A petición de Dani ("simbolos mas grandes... claro para lo
  // que representa, balon, entrenamiento reloj y evento chicheta"), ahora
  // son de verdad un balón, un reloj y una chincheta -- el color del equipo
  // se mantiene (relleno del icono), la forma ya no hace falta para
  // distinguir el tipo porque el propio dibujo lo dice.
  // -----------------------------------------------------------------------
  function calMarkIcon(type, color, size) {
    const s = size || 15;
    const stroke = "rgba(0,0,0,0.18)";
    if (type === "match") {
      return `<svg class="cal-mark" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="${color}" stroke="${stroke}" stroke-width="0.8"/>
        <path d="M12 2v20M2 12h20M8 3c-4 3-4 15 0 18M16 3c4 3 4 15 0 18" stroke="rgba(255,255,255,0.85)" stroke-width="1.1" fill="none"/>
      </svg>`;
    }
    if (type === "training") {
      return `<svg class="cal-mark" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="${color}" stroke="${stroke}" stroke-width="0.8"/>
        <path d="M12 6.5v5.5l3.6 2.2" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </svg>`;
    }
    // event -> chincheta (map pin)
    return `<svg class="cal-mark" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true">
      <path d="M12 2C7.8 2 4.3 5.4 4.3 9.5 4.3 15 12 22 12 22s7.7-7 7.7-12.5C19.7 5.4 16.2 2 12 2Z" fill="${color}" stroke="${stroke}" stroke-width="0.8"/>
      <circle cx="12" cy="9.5" r="2.7" fill="#fff"/>
    </svg>`;
  }

  function populateCalendarTeamFilter() {
    const sel = document.getElementById("cal-team-filter");
    if (!sel) return;
    const current = sel.value;
    sel.innerHTML = '<option value="">All teams</option>' + orgTeamRoster.map((t) => `<option value="${escapeHtml(t.key)}">${escapeHtml(t.label)}</option>`).join("");
    if (orgTeamRoster.some((t) => t.key === current)) sel.value = current;
    else calendarTeamFilter = sel.value = "";
  }
  document.getElementById("cal-team-filter").addEventListener("change", (e) => {
    calendarTeamFilter = e.target.value;
    renderCalendarGrid(calendarLastFirstDay, calendarLastLastDay);
    renderCalendarLegend();
  });

  function renderCalendarLegend() {
    const el = document.getElementById("cal-legend");
    if (!el) return;
    // Más allá de las 8 entradas de la paleta, un equipo comparte el gris
    // de "Other teams" -- no se lista además con su propio nombre, para
    // no repetir el mismo punto gris dos veces en la leyenda.
    const teamsToShow = calendarTeamFilter ? orgTeamRoster.filter((t) => t.key === calendarTeamFilter) : orgTeamRoster.slice(0, TEAM_PALETTE.length);
    const teamSwatch = (color) => `<span class="cal-legend-swatch" style="width:13px; height:13px; border-radius:50%; background:${color}; box-shadow: inset 0 0 0 1px rgba(0,0,0,0.12);"></span>`;
    const teamItems = teamsToShow.map((t) => `<span class="cal-legend-item">${teamSwatch(t.color)}${escapeHtml(t.label)}</span>`).join("");
    const hasOverflow = !calendarTeamFilter && orgTeamRoster.length > TEAM_PALETTE.length;
    const overflowItem = hasOverflow ? `<span class="cal-legend-item">${teamSwatch(TEAM_COLOR_OTHER)}Other teams</span>` : "";
    const wholeClubItem = `<span class="cal-legend-item">${teamSwatch(TEAM_COLOR_NONE)}Whole club</span>`;
    // El grupo "Type" usa gris neutro (var(--muted), resuelto a un hex fijo
    // porque va dentro de un SVG) -- el color de verdad (equipo) ya se ve en
    // el grupo de abajo; aquí solo importa que el dibujo se reconozca.
    const TYPE_ICON_COLOR = "#8a8a90";
    el.innerHTML = `
      <div class="cal-legend-group">
        <span class="cal-legend-group-title">Type</span>
        <div class="cal-legend-items">
          <span class="cal-legend-item">${calMarkIcon("match", TYPE_ICON_COLOR, 15)}Match</span>
          <span class="cal-legend-item">${calMarkIcon("training", TYPE_ICON_COLOR, 15)}Training</span>
          <span class="cal-legend-item">${calMarkIcon("event", TYPE_ICON_COLOR, 15)}Event</span>
        </div>
      </div>
      <div class="cal-legend-group">
        <span class="cal-legend-group-title">Team</span>
        <div class="cal-legend-items">${teamItems || '<span class="cal-legend-item">No teams yet</span>'}${overflowItem}${wholeClubItem}</div>
      </div>`;
  }

  // ============================================================================
  // 21. CALENDAR: MONTH VIEW
  // Reads the matches, trainings and events of the month and draws the grid.
  // ============================================================================

  let calendarViewDate = new Date();
  let calendarEventsByDay = {};
  let calendarLastFirstDay = null, calendarLastLastDay = null;

  async function loadCalendar() {
    if (!currentOrgId) return;
    await loadOrgTeamRoster();
    populateCalendarTeamFilter();
    const year = calendarViewDate.getFullYear();
    const month = calendarViewDate.getMonth(); // 0-indexado
    document.getElementById("cal-month-label").textContent = calendarViewDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const pad = (n) => String(n).padStart(2, "0");
    const startStr = `${year}-${pad(month + 1)}-01`;
    const endStr = `${year}-${pad(month + 1)}-${pad(lastDay.getDate())}`;

    const [{ data: matches }, { data: trainings }, eventsRes] = await Promise.all([
      supabaseClient.from("matches").select("id, date, opponent, location, team, team_category, team_gender").eq("organization_id", currentOrgId).gte("date", startStr).lte("date", endStr),
      supabaseClient.from("trainings").select("id, date, title, team, team_category, team_gender").eq("organization_id", currentOrgId).gte("date", startStr).lte("date", endStr),
      // La tabla "events" es opcional (paso extra de configuración) -- si
      // todavía no existe, simplemente no mostramos ese tercer tipo, sin
      // romper el resto del calendario.
      supabaseClient.from("events").select("id, date, title, team, team_category, team_gender").eq("organization_id", currentOrgId).gte("date", startStr).lte("date", endStr).then((r) => r, () => ({ data: [] })),
    ]);
    const events = (eventsRes && eventsRes.data) || [];

    calendarEventsByDay = {};
    (matches || []).forEach((m) => {
      (calendarEventsByDay[m.date] = calendarEventsByDay[m.date] || { matches: [], trainings: [], events: [] }).matches.push(m);
    });
    (trainings || []).forEach((t) => {
      (calendarEventsByDay[t.date] = calendarEventsByDay[t.date] || { matches: [], trainings: [], events: [] }).trainings.push(t);
    });
    events.forEach((e) => {
      (calendarEventsByDay[e.date] = calendarEventsByDay[e.date] || { matches: [], trainings: [], events: [] }).events.push(e);
    });

    calendarLastFirstDay = firstDay; calendarLastLastDay = lastDay;
    renderCalendarGrid(firstDay, lastDay);
    renderCalendarLegend();
  }

  const CAL_MAX_MARKS = 4;

  // Un ítem pasa el filtro si no hay filtro activo, si es exactamente el
  // equipo elegido, o si es un evento "club entero" (sin equipo) -- esos
  // últimos aplican a todos los equipos por igual, así que se siguen
  // viendo aunque estés mirando un equipo en concreto.
  function calendarItemPassesFilter(item) {
    if (!calendarTeamFilter) return true;
    if (!item.team) return true;
    return teamRosterKey(item.team, item.team_category, item.team_gender) === calendarTeamFilter;
  }

  function dayMarksHtml(dateStr) {
    const ev = calendarEventsByDay[dateStr];
    if (!ev) return { html: "", count: 0 };
    const items = [];
    ev.matches.forEach((m) => { if (calendarItemPassesFilter(m)) items.push({ type: "match", color: teamColorFor(m.team, m.team_category, m.team_gender) }); });
    ev.trainings.forEach((t) => { if (calendarItemPassesFilter(t)) items.push({ type: "training", color: teamColorFor(t.team, t.team_category, t.team_gender) }); });
    ev.events.forEach((e) => { if (calendarItemPassesFilter(e)) items.push({ type: "event", color: teamColorFor(e.team, e.team_category, e.team_gender) }); });
    if (items.length === 0) return { html: "", count: 0 };
    const shown = items.slice(0, CAL_MAX_MARKS);
    const overflow = items.length - shown.length;
    let html = shown.map((it) => calMarkIcon(it.type, it.color)).join("");
    if (overflow > 0) html += `<span class="cal-day-overflow">+${overflow}</span>`;
    return { html, count: items.length };
  }

  function renderCalendarGrid(firstDay, lastDay) {
    const grid = document.getElementById("calendar-grid");
    const pad = (n) => String(n).padStart(2, "0");
    const year = firstDay.getFullYear();
    const month = firstDay.getMonth();
    const startWeekday = firstDay.getDay(); // 0 = dimanche
    const daysInMonth = lastDay.getDate();
    // Dani, test funcional ronda 30 (hallazgo MEDIO nº11): toISOString()
    // siempre da la fecha en UTC, pero `dateStr` de cada celda (más
    // abajo) se arma con year/month/getDate() -- fecha LOCAL. Para
    // cualquiera fuera de UTC+0, hay una franja horaria todos los días
    // (más ancha cuanto más lejos de UTC) en la que ninguna celda -- o
    // la equivocada -- queda marcada como "hoy". Se arma con el mismo
    // método que `dateStr`, así las dos comparan lo mismo.
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

    let html = '<div style="display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:4px; font-size:12px; color:var(--muted); text-align:center; margin-bottom:6px; font-weight:600;">';
    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((d) => { html += `<div>${d}</div>`; });
    html += '</div><div style="display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:4px;">';
    for (let i = 0; i < startWeekday; i++) html += "<div></div>";
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${pad(month + 1)}-${pad(d)}`;
      const isToday = dateStr === todayStr;
      const marks = dayMarksHtml(dateStr);
      const bg = isToday ? "var(--accent-tint)" : "transparent";
      const fg = isToday ? "var(--accent-deep)" : "var(--ink)";
      const weight = isToday || marks.count ? "700" : "500";
      const todayRing = isToday ? "box-shadow:inset 0 0 0 2px var(--ink);" : "";
      html += `<button type="button" class="cal-day-btn" data-date="${dateStr}" style="aspect-ratio:1; border-radius:8px; font-size:14px; border:none; background:${bg}; color:${fg}; font-weight:${weight}; cursor:pointer; ${todayRing}"><span class="cal-day-num">${d}</span><span class="cal-day-marks">${marks.html}</span></button>`;
    }
    html += "</div>";
    grid.innerHTML = html;

    grid.querySelectorAll("button[data-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dateStr = btn.dataset.date;
        const d = new Date(dateStr + "T00:00:00");
        const label = d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
        openCalendarAddModal(dateStr, label);
      });
    });
  }

  // ============================================================================
  // 22. CALENDAR: ADD OR DELETE
  // Window of one day: what is on it, and a form to add a match, training or event. A season starts
  // in August.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Ventana única para añadir algo a un día: elige Match / Training /
  // Comment (evento), rellena lo básico, y al guardar crea la fila DE
  // VERDAD en matches/trainings/events -- por eso aparece automáticamente
  // en Match day / Training builder también, sin ningún paso extra (la
  // misma idea de "bidireccional" que ya tiene el calendario para leer,
  // ahora también para crear).
  // -----------------------------------------------------------------------
  // La temporada ("2026-2027") no se le pregunta a nadie -- se calcula
  // sola a partir de la fecha, siguiendo la convención habitual de que
  // la temporada empieza en agosto.
  function pivotSeasonFromDate(dateStr) {
    const [y, m] = dateStr.split("-").map(Number);
    return m >= 8 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
  }

  function openCalendarAddModal(dateStr, dayLabel) {
    const ev = calendarEventsByDay[dateStr] || { matches: [], trainings: [], events: [] };
    const delBtn = (table, id) => `<button type="button" class="cal-del-btn" data-del-table="${table}" data-del-id="${id}" title="Delete" style="background:none; border:none; cursor:pointer; color:#b91c1c; padding:6px; border-radius:8px; flex-shrink:0; display:inline-flex; align-items:center; justify-content:center;" onmouseover="this.style.background='#fee2e2'" onmouseout="this.style.background='none'"><svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M18 7l-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7"/><path d="M10 11v6M14 11v6"/></svg></button>`;
    const teamDot = (team, category, gender) => `<span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${teamColorFor(team, category, gender)}; box-shadow:inset 0 0 0 1px rgba(0,0,0,0.12); margin-right:5px; flex-shrink:0;"></span>`;
    let existingRows = "";
    ev.matches.forEach((m) => {
      existingRows += `<div class="activity-row" style="align-items:center;"><div class="activity-icon" style="background:var(--accent-tint); color:var(--accent-deep);">🏀</div><div class="activity-text" style="flex:1;"><strong>vs ${escapeHtml(m.opponent || "TBD")}</strong><span>${teamDot(m.team, m.team_category, m.team_gender)}${escapeHtml(m.team || "")}${m.location ? " · " + escapeHtml(m.location) : ""}</span></div>${delBtn("matches", m.id)}</div>`;
    });
    ev.trainings.forEach((t) => {
      existingRows += `<div class="activity-row" style="align-items:center;"><div class="activity-icon" style="background:#e7e5f5; color:var(--navy);">⏱</div><div class="activity-text" style="flex:1;"><strong>${escapeHtml(t.title || "Training session")}</strong><span>${teamDot(t.team, t.team_category, t.team_gender)}${escapeHtml(t.team || "")}</span></div>${delBtn("trainings", t.id)}</div>`;
    });
    ev.events.forEach((e) => {
      existingRows += `<div class="activity-row" style="align-items:center;"><div class="activity-icon" style="background:#dcfce7; color:#16a34a;">📌</div><div class="activity-text" style="flex:1;"><strong>${escapeHtml(e.title)}</strong><span>${teamDot(e.team, e.team_category, e.team_gender)}${e.team ? escapeHtml(e.team) : "Whole club"}</span></div>${delBtn("events", e.id)}</div>`;
    });

    const overlay = document.createElement("div");
    overlay.className = "onboard-overlay";
    overlay.id = "cal-add-overlay";
    overlay.innerHTML = `
      <div class="onboard-card" style="max-width:420px;">
        <h2 style="margin-bottom:4px;">${escapeHtml(dayLabel)}</h2>
        ${existingRows ? `<div style="border-bottom:1px solid var(--line); padding-bottom:10px; margin-bottom:10px;">${existingRows}</div>` : ""}
        <p style="margin-top:0;">Add something?</p>
        <div style="display:flex; gap:8px; margin-bottom:16px;">
          <button type="button" class="btn btn-secondary cal-type-btn" data-type="match" style="flex:1;">🏀 Match</button>
          <button type="button" class="btn btn-secondary cal-type-btn" data-type="training" style="flex:1;">⏱ Training</button>
          <button type="button" class="btn btn-secondary cal-type-btn" data-type="event" style="flex:1;">📌 Event</button>
        </div>
        <div id="cal-add-fields"></div>
        <div style="display:flex; gap:8px; margin-top:16px;">
          <button id="cal-add-cancel-btn" class="btn btn-secondary" style="flex:1;">Close</button>
          <button id="cal-add-save-btn" class="btn btn-primary" style="flex:1;" disabled>Save</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    overlay.querySelectorAll(".cal-del-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const table = btn.dataset.delTable;
        const id = btn.dataset.delId;
        if (!await pivotConfirm("Are you sure you want to delete this? It'll also disappear from its module and from Recent activity.")) return;
        try {
          const { error } = await supabaseClient.from(table).delete().eq("id", id);
          if (error) throw error;
          overlay.remove();
          loadCalendar();
          loadRecentActivity();
          showMessage("Deleted.", "success");
        } catch (err) {
          showMessage(err.message || "Couldn't delete that.", "error");
        }
      });
    });

    let selectedType = null;
    const fieldsEl = overlay.querySelector("#cal-add-fields");
    const saveBtn = overlay.querySelector("#cal-add-save-btn");

    // Los equipos vienen de orgTeamRoster (ya cargado por loadCalendar --
    // mismo listado que colorea el calendario y alimenta su filtro, con
    // categoría Y género). Ya no se puede escribir un equipo nuevo aquí a
    // mano: si no existe todavía, se manda a crearlo primero en Roster --
    // así no se cuelan equipos "sueltos" sin género que luego no
    // coincidan con el que ya está dado de alta.
    const noTeamsHint = `<p style="margin:0 0 10px; font-size:12.5px; color:var(--muted);">No teams yet — <a href="../roster/roster.html" style="color:var(--accent-deep); font-weight:600;">create one first in Roster</a>, then come back.</p>`;

    const teamFieldHtml = `
        <label style="display:block; font-size:14px; font-weight:600; margin-bottom:4px;">Team</label>
        <select id="cal-field-team" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; font-size:14.5px; margin-bottom:6px;"></select>
        <div id="cal-field-team-hint"></div>`;

    const FIELD_TEMPLATES = {
      match: `
        <label style="display:block; font-size:14px; font-weight:600; margin-bottom:4px;">Opponent</label>
        <input id="cal-field-opponent" type="text" placeholder="e.g. Madrid Hoops" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; font-size:14.5px; margin-bottom:10px;" />
        ${teamFieldHtml}
        <label style="display:block; font-size:14px; font-weight:600; margin-bottom:4px;">Location (optional)</label>
        <input id="cal-field-location" type="text" placeholder="e.g. Pabellón Municipal" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; font-size:14.5px;" />`,
      training: `
        <label style="display:block; font-size:14px; font-weight:600; margin-bottom:4px;">Title</label>
        <input id="cal-field-title" type="text" placeholder="e.g. Competition week" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; font-size:14.5px; margin-bottom:10px;" />
        ${teamFieldHtml}`,
      event: `
        <label style="display:block; font-size:14px; font-weight:600; margin-bottom:4px;">Comment / title</label>
        <input id="cal-field-title" type="text" placeholder="e.g. Championship game, Team photo day…" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; font-size:14.5px; margin-bottom:10px;" />
        <label style="display:block; font-size:14px; font-weight:600; margin-bottom:4px;">Team (optional — leave as "Whole club" for a general event)</label>
        <select id="cal-field-team" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; font-size:14.5px; margin-bottom:6px;"><option value="">Whole club</option></select>
        <div id="cal-field-team-hint"></div>`,
    };

    function wireTeamSelect() {
      const sel = document.getElementById("cal-field-team");
      const hintEl = document.getElementById("cal-field-team-hint");
      if (!sel) return;
      const isEventOptional = selectedType === "event";
      sel.innerHTML = (isEventOptional ? '<option value="">Whole club</option>' : "") + orgTeamRoster.map((t) => `<option value="${escapeHtml(t.key)}">${escapeHtml(t.label)}</option>`).join("");
      if (orgTeamRoster.length === 0) {
        if (hintEl) hintEl.innerHTML = noTeamsHint;
        if (!isEventOptional) { sel.disabled = true; saveBtn.disabled = true; }
      } else {
        sel.disabled = false;
        if (hintEl) hintEl.innerHTML = "";
      }
    }

    function getTeamValue() {
      const sel = document.getElementById("cal-field-team");
      if (!sel || !sel.value) return "";
      return sel.value.split("|||")[0];
    }

    function getTeamCategoryValue() {
      const sel = document.getElementById("cal-field-team");
      if (!sel || !sel.value) return "";
      return sel.value.split("|||")[1] || "";
    }

    function getTeamGenderValue() {
      const sel = document.getElementById("cal-field-team");
      if (!sel || !sel.value) return "";
      return sel.value.split("|||")[2] || "";
    }

    overlay.querySelectorAll(".cal-type-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedType = btn.dataset.type;
        overlay.querySelectorAll(".cal-type-btn").forEach((b) => {
          b.style.background = b === btn ? "var(--accent)" : "transparent";
          b.style.color = b === btn ? "#fff" : "var(--ink)";
        });
        fieldsEl.innerHTML = FIELD_TEMPLATES[selectedType];
        saveBtn.disabled = false;
        if (selectedType === "match" || selectedType === "training" || selectedType === "event") wireTeamSelect();
      });
    });

    overlay.querySelector("#cal-add-cancel-btn").addEventListener("click", () => overlay.remove());
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });

    saveBtn.addEventListener("click", async () => {
      if (!selectedType || !currentOrgId) return;
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
      try {
        const season = pivotSeasonFromDate(dateStr);
        if (selectedType === "match") {
          const opponent = document.getElementById("cal-field-opponent").value.trim();
          if (!opponent) throw new Error("Opponent is required for a match.");
          const team = getTeamValue();
          if (!team) throw new Error("Team is required.");
          const location = document.getElementById("cal-field-location").value.trim();
          const row = { organization_id: currentOrgId, date: dateStr, opponent, team, season, team_category: getTeamCategoryValue() || null, team_gender: getTeamGenderValue() || null };
          if (location) row.location = location;
          const { error } = await supabaseClient.from("matches").insert(row);
          if (error) throw error;
        } else if (selectedType === "training") {
          const title = document.getElementById("cal-field-title").value.trim();
          if (!title) throw new Error("Title is required for a training session.");
          const team = getTeamValue();
          if (!team) throw new Error("Team is required.");
          const row = { organization_id: currentOrgId, date: dateStr, title, team, season, team_category: getTeamCategoryValue() || null, team_gender: getTeamGenderValue() || null };
          const { error } = await supabaseClient.from("trainings").insert(row);
          if (error) throw error;
        } else {
          const title = document.getElementById("cal-field-title").value.trim();
          if (!title) throw new Error("Please write a comment/title.");
          const team = getTeamValue();
          const row = { organization_id: currentOrgId, date: dateStr, title };
          if (team) { row.team = team; row.season = season; row.team_category = getTeamCategoryValue() || null; row.team_gender = getTeamGenderValue() || null; }
          const { error } = await supabaseClient.from("events").insert(row);
          if (error) throw error;
        }
        overlay.remove();
        await Promise.all([loadCalendar(), loadRecentActivity(), loadUpNext(), loadAlerts()]);
        showMessage("Added to the calendar — and it'll show up in its module too.", "success");
      } catch (err) {
        saveBtn.disabled = false;
        saveBtn.textContent = "Save";
        showMessage(err.message || "Couldn't save that.", "error");
      }
    });
  }

  // ============================================================================
  // 23. CALENDAR: CHANGE MONTH
  // Previous and next month.
  // ============================================================================

  document.getElementById("cal-prev-btn").addEventListener("click", () => {
    calendarViewDate = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() - 1, 1);
    loadCalendar();
  });
  document.getElementById("cal-next-btn").addEventListener("click", () => {
    calendarViewDate = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() + 1, 1);
    loadCalendar();
  });

  // ============================================================================
  // 24. ICONS, COLOURS AND RELATIVE TIME
  // Look of the activity list and texts such as "3h ago".
  // ============================================================================

  // -----------------------------------------------------------------------
  // "Recent activity" -- un petit flux fabriqué côté client, PAS une
  // table dédiée : on prend les quelques lignes les plus récentes de
  // chaque table pertinente (created_at), on les mélange, on trie, on
  // garde le top 5. Pas de nouvelle table à maintenir.
  // -----------------------------------------------------------------------
  const ACTIVITY_ICONS = {
    exercise: '<g transform="scale(0.375)"><g><g><polyline points="36.13 6.64 41.79 6.64 41.79 12.61 22.21 12.61 22.21 6.64 27.87 6.64"/><path d="M27.87,6.64c0-2.28,1.85-4.13,4.13-4.13s4.13,1.85,4.13,4.13"/></g><polyline points="41.79 8.6 55.33 8.6 55.33 61.49 8.67 61.49 8.67 8.6 22.21 8.6"/></g><circle cx="19.08" cy="22.15" r="3.13"/><circle cx="46.01" cy="46.32" r="3.13"/><circle cx="36.13" cy="31.35" r="3.13"/><g><line x1="15.13" y1="38.18" x2="20.83" y2="43.97"/><line x1="20.83" y1="38.18" x2="15.13" y2="43.97"/></g><g><line x1="43.16" y1="19.02" x2="48.86" y2="24.81"/><line x1="48.86" y1="19.02" x2="43.16" y2="24.81"/></g><g><line x1="27.87" y1="50.15" x2="33.57" y2="55.93"/><line x1="33.57" y1="50.15" x2="27.87" y2="55.93"/></g><path d="M22.85,27.43s-.14,14.97,16.41,16.53"/><line x1="36.13" y1="24.21" x2="36.13" y2="16.58"/></g>',
    play: '<g transform="scale(0.375)"><rect x="2.43" y="9.83" width="59.13" height="44.35"/><path d="M2.44,48.82c9.75-1.29,17.22-8.32,17.22-16.82S12.19,16.46,2.44,15.18"/><circle cx="12.01" cy="32" r="4.54"/><circle cx="32" cy="32" r="7.82"/><rect x="2.43" y="24.53" width="9.57" height="14.94"/><path d="M61.56,15.18c-9.75,1.29-17.22,8.32-17.22,16.82,0,8.5,7.46,15.54,17.22,16.82"/><rect x="51.99" y="24.53" width="9.57" height="14.94" transform="translate(113.56 64) rotate(-180)"/><line x1="32" y1="9.83" x2="32" y2="54.17"/><circle cx="51.99" cy="32" r="4.54"/></g>',
    match: '<g transform="scale(0.375)"><polyline points="32 13.75 23.1 6.4 16.3 8.74 1.65 19.78 11.63 31.04 16.82 28.49 16.82 57.6 32 57.6"/><polyline points="4.88 23.43 16.82 14.33 16.82 28.49"/><line x1="16.82" y1="21.12" x2="8.47" y2="27.48"/><polyline points="23.1 57.6 23.1 6.4 40.9 6.4 40.9 57.6"/><line x1="29.38" y1="57.6" x2="29.38" y2="11.59"/><polyline points="32 13.75 40.9 6.4 47.7 8.74 62.35 19.78 52.37 31.04 47.18 28.49 47.18 57.6 32 57.6"/><polyline points="59.12 23.43 47.18 14.33 47.18 28.49"/><line x1="55.53" y1="27.48" x2="47.18" y2="21.12"/><line x1="34.62" y1="57.6" x2="34.62" y2="11.59"/></g>',
    training: '<g transform="scale(0.375)"><circle cx="32.02" cy="36.65" r="24.65"/><g><path d="M31.98,17.39c10.64,0,19.26,8.62,19.26,19.26s-8.62,19.26-19.26,19.26-18.5-7.88-19.2-17.88"/><circle cx="31.98" cy="36.65" r="3.87"/><line x1="29.36" y1="33.81" x2="21.76" y2="25.58"/></g><rect x="26.15" y="2.58" width="11.74" height="5.74" rx="2.87" ry="2.87"/><line x1="32.02" y1="12" x2="32.02" y2="8.31"/><g><g><rect x="3.48" y="12.3" width="11.74" height="5.74" rx="2.87" ry="2.87" transform="translate(-8.12 11.64) rotate(-46.93)"/><line x1="14.13" y1="19.69" x2="11.42" y2="17.15"/></g><g><rect x="48.75" y="12.3" width="11.74" height="5.74" rx="2.87" ry="2.87" transform="translate(27.65 -34.69) rotate(46.07)"/><line x1="52.53" y1="17.14" x2="49.89" y2="19.68"/></g></g></g>',
    assessment: '<g transform="scale(0.375)"><path d="M58.02,49.76c-19.51,1.3-44.05.31-52.52-.11-1.7-.08-3.03-1.49-3.03-3.19v-1.8c0-1.52,1.07-2.83,2.56-3.13l14.23-2.89c2.83-.57,5.75-.57,8.58,0l16.04,3.25c1.48.3,2.99.44,4.49.43l9.36-.09c2.09-.02,3.8,1.67,3.8,3.77h0c0,1.99-1.54,3.63-3.52,3.76Z"/><path d="M4.03,41.9l-.14-15.4c-.01-2.09,1.16-4.01,3.06-5l14.28-7.46c1.99-1.04,4.48-.23,5.4,1.75l3.33,7.09,16.76,9.81h6.51c3.38,0,6.13,2.63,6.13,5.9v4"/><polyline points="36.36 26.62 32.14 32.91 27.12 29.53 31.14 23.56"/><polyline points="44.45 31.36 41.65 35.53 36.63 32.16 39.23 28.3"/><path d="M16.91,16.31v4.4c0,3.31-1.82,6.35-4.72,7.93l-8.24,4.44"/></g>',
    event: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    // Dani 2026-09-17 (ronda30-feature): "New coach joined" en Recent
    // activity -- ver el comentario junto a la consulta a "memberships"
    // en loadRecentActivity() más abajo para el porqué y las limitaciones.
    coach: '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
  };

  // Un color por tipo en "Recent activity" -- antes todos los iconos
  // salían del mismo naranja por defecto de .activity-icon, así que no
  // se distinguía un partido de un entreno de un ejercicio de un vistazo.
  // match/training/event reutilizan los mismos colores que ya usa el
  // popup de "añadir al calendario" (más arriba, openCalendarAddModal),
  // para que un partido/entreno/evento se vea igual en todas partes.
  const ACTIVITY_COLORS = {
    match: { bg: "var(--accent-tint)", fg: "var(--accent-deep)" },
    training: { bg: "#e7e5f5", fg: "var(--navy)" },
    event: { bg: "#dcfce7", fg: "#16a34a" },
    exercise: { bg: "#d7f5f0", fg: "#0f766e" },
    play: { bg: "#dbeafe", fg: "#1d4ed8" },
    assessment: { bg: "#ede9fe", fg: "#6d28d9" },
    coach: { bg: "#fef3c7", fg: "#b45309" },
  };

  function timeAgo(iso) {
    if (!iso || isNaN(new Date(iso).getTime())) return "";
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(iso).toLocaleDateString("en-US");
  }

  // ============================================================================
  // 25. HIDING NOTICES
  // The small x on a notice hides it on this device until its content changes; "Show again" brings
  // all of them back.
  // ============================================================================


  // -----------------------------------------------------------------------
  // "Up next" / "To do" (2026-11-06, revisión global): lo que un entrenador
  // quiere ver al abrir la app -- lo próximo que viene y lo que se quedó
  // sin hacer. Todo sale de las mismas tablas que el calendario; si una
  // consulta falla, esa parte simplemente no se muestra.
  // -----------------------------------------------------------------------
  // -----------------------------------------------------------------------
  // "Getting started" (clubs nuevos) y "What's new" (2026-11-07).
  // Los pasos se marcan solos según lo que ya existe en el club.
  // -----------------------------------------------------------------------
  // -----------------------------------------------------------------------
  // Ocultar avisos del Panel (2026-11-21). Cada elemento de "Up next", "To do",
  // "Heads up" y "What's new" tiene un botón × para ocultarlo. Se recuerda en
  // este navegador (por persona y club). Vuelve a salir SOLO si cambia:
  //  - avisos con número ("3 sin asistencia", "2 sin evaluar"): si el número SUBE;
  //  - próximos entrenos/partidos: si cambian de fecha o de título;
  //  - novedades: no vuelven (son fijas).
  // "Show them again" (bajo las tarjetas) los restaura todos.
  // -----------------------------------------------------------------------
  const dmKey = () => "pivot-dismissed-" + (currentUserId || "anon") + "-" + (currentOrgId || "none");
  function dmLoad() { try { const o = JSON.parse(localStorage.getItem(dmKey()) || "{}"); return (o && typeof o === "object") ? o : {}; } catch (e) { return {}; } }
  function dmSave(o) { try { localStorage.setItem(dmKey(), JSON.stringify(o)); } catch (e) {} }
  // ¿Está oculto ahora? sig = firma (texto) o n = cantidad actual
  function dmHidden(id, sig, n) {
    const e = dmLoad()[id]; if (!e) return false;
    if (typeof n === "number") return typeof e.n === "number" && n <= e.n;
    return e.s === String(sig == null ? "" : sig);
  }
  function dmBtn(id, sig, n) {
    return `<button type="button" class="dm-x" data-dm-id="${escapeHtml(id)}" data-dm-sig="${escapeHtml(String(sig == null ? "" : sig))}"${typeof n === "number" ? ` data-dm-n="${n}"` : ""} title="${escapeHtml(_t("Hide this"))}" aria-label="${escapeHtml(_t("Hide this"))}">×</button>`;
  }
  let dmShown = { up: [], todo: [], alerts: [], news: [] };   // ids visibles tras filtrar -> para contar ocultos
  let dmAll = { up: 0, todo: 0, alerts: 0, news: 0 };         // cuántos existen
  function dmRefreshRestore() {
    const hidden = (dmAll.up - dmShown.up.length) + (dmAll.todo - dmShown.todo.length) + (dmAll.alerts - dmShown.alerts.length) + (dmAll.news - dmShown.news.length);
    const el = document.getElementById("dm-restore");
    if (!el) return;
    if (hidden > 0) { document.getElementById("dm-restore-text").textContent = _t(hidden === 1 ? "{n} hidden item." : "{n} hidden items.", { n: hidden }); el.style.display = ""; }
    else el.style.display = "none";
  }
  const dmRepaint = { up: null, alerts: null, news: null };
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest && ev.target.closest(".dm-x");
    if (b) {
      const o = dmLoad(); const entry = { s: b.getAttribute("data-dm-sig") || "", t: Date.now() };
      if (b.hasAttribute("data-dm-n")) entry.n = Number(b.getAttribute("data-dm-n"));
      o[b.getAttribute("data-dm-id")] = entry; dmSave(o);
      Object.keys(dmRepaint).forEach((k) => { if (dmRepaint[k]) dmRepaint[k](); });
      return;
    }
    if (ev.target && ev.target.id === "dm-restore-btn") {
      dmSave({});
      Object.keys(dmRepaint).forEach((k) => { if (dmRepaint[k]) dmRepaint[k](); });
    }
  });

  // ============================================================================
  // 26. GETTING STARTED
  // The five first steps. Disappears when they are done or hidden.
  // ============================================================================

  async function loadGettingStarted() {
    if (!currentOrgId) return;
    const card = document.getElementById("gs-card");
    try {
      const key = "pivot-gs-hidden-" + currentOrgId;
      let hidden = false; try { hidden = localStorage.getItem(key) === "1"; } catch (e) {}
      const has = async (table) => { const r = await supabaseClient.from(table).select("id").eq("organization_id", currentOrgId).limit(1).then((x) => x, () => null); return !!(r && !r.error && r.data && r.data.length); };
      const [pl, ex, tr, att, ma] = await Promise.all([has("players"), has("exercises"), has("trainings"), has("attendance"), has("matches")]);
      const steps = [
        { done: pl, label: _t("Create your team and add your players"), href: "../roster/roster.html" },
        { done: ex, label: _t("Create or pick your first exercises"), href: "../exercises/exercises.html" },
        { done: tr, label: _t("Plan a training session"), href: "../training/training.html" },
        { done: att, label: _t("Take attendance"), href: "../attendance/attendance.html" },
        { done: ma, label: _t("Add a match"), href: "../match/match.html" },
      ];
      const doneN = steps.filter((x) => x.done).length;
      if (doneN === steps.length || hidden) { card.style.display = "none"; return; }
      document.getElementById("gs-progress").textContent = _t("{done} of {total} done", { done: doneN, total: steps.length });
      document.getElementById("gs-steps").innerHTML = steps.map((x) => `<a class="gs-step${x.done ? " done" : ""}" href="${x.href}"><span class="gs-tick">${x.done ? "✓" : ""}</span><span class="gs-label">${escapeHtml(x.label)}</span></a>`).join("");
      document.getElementById("gs-dismiss-btn").onclick = () => { try { localStorage.setItem(key, "1"); } catch (e) {} card.style.display = "none"; };
      card.style.display = "";
    } catch (err) { console.error("loadGettingStarted error:", err); card.style.display = "none"; }
  }

  // ============================================================================
  // 27. WHAT'S NEW
  // Fixed list of news. Add new entries at the top; the first id decides the "New" badge.
  // ============================================================================

  // Novedades: lista estática (más reciente primero). El id de la primera
  // entrada se guarda al abrir la tarjeta, y deja de salir "New".
  const NEWS = [
    { id: "2026-11-13-a", date: "2026-11-13", title: "Season plan", text: "A new page per team: objectives (global ones from PlayPivot and your own), % of training time and sessions per theme, what is still missing, tips, and a season report in PDF or Excel." },
    { id: "2026-11-13-b", date: "2026-11-13", title: "Copy roster from another season", text: "In Roster, start a new season by copying players from a previous one in two clicks." },
    { id: "2026-11-13-c", date: "2026-11-13", title: "Only what you measure", text: "Profiles, stats and comparisons now show only the stats you actually record, and Stats has a playing-time balance." },
    { id: "2026-11-07-a", date: "2026-11-07", title: "Player profile", text: "In Roster, click a player's name to see attendance, matches, stats and assessments in one place." },
    { id: "2026-11-07-b", date: "2026-11-07", title: "Periods grid in Match day", text: "Mark who plays each period with one tap; the app counts periods played and as sub, and warns if a period doesn't have exactly 4 on court." },
    { id: "2026-11-07-c", date: "2026-11-07", title: "Training: duplicate and court mode", text: "Duplicate a session in one click, or open Court mode for a big screen with the current exercise and a timer." },
    { id: "2026-11-06-a", date: "2026-11-06", title: "Take attendance", text: "In Attendance, tap \"Take attendance\" to mark a whole session from your phone, one player per row." },
    { id: "2026-11-06-b", date: "2026-11-06", title: "Up next and To do", text: "The Dashboard now shows what's coming and what's missing: trainings without attendance, matches without score or stats." },
    { id: "2026-11-06-c", date: "2026-11-06", title: "Cleaner Settings and Library", text: "Settings is split into tabs with one Sharing card, and every exercise in the Library shows a thumbnail of its diagram." },
    { id: "2026-11-02-a", date: "2026-11-02", title: "Periods as sub", text: "Match day tracks how many periods each player started on the bench, and Stats shows it." },
  ];
  function renderNews() {
    const card = document.getElementById("news-card");
    const key = "pivot-news-seen";
    let seen = ""; try { seen = localStorage.getItem(key) || ""; } catch (e) {}
    const paint = () => {
      const vis = NEWS.filter((n) => !dmHidden("news:" + n.id, ""));
      dmAll.news = NEWS.length; dmShown.news = vis;
      document.getElementById("news-list").innerHTML = vis.map((n) => `<div class="dm-row"><div class="news-item news-body"><strong>${escapeHtml(_t(n.title))}</strong> <small>${escapeHtml(new Date(n.date + "T00:00:00").toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }))}</small><p>${escapeHtml(_t(n.text))}</p></div>${dmBtn("news:" + n.id, "")}</div>`).join("");
      document.getElementById("news-new-badge").style.display = (vis.length && seen !== NEWS[0].id) ? "" : "none";
      card.style.display = vis.length ? "" : "none";
      dmRefreshRestore();
    };
    dmRepaint.news = paint;
    paint();
    card.ontoggle = () => { if (card.open) { seen = NEWS[0].id; try { localStorage.setItem(key, NEWS[0].id); } catch (e) {} document.getElementById("news-new-badge").style.display = "none"; } };
  }

  // ============================================================================
  // 28. UP NEXT AND TO DO
  // Next 30 days, plus what is missing from the last 60: trainings without attendance, matches
  // without score or stats.
  // ============================================================================

  async function loadUpNext() {
    if (!currentOrgId) return;
    const row = document.getElementById("upnext-row");
    try {
      const pad = (n) => String(n).padStart(2, "0");
      const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const now = new Date();
      const today = ymd(now);
      const from = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 60));
      const to = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30));
      const [mRes, tRes, eRes] = await Promise.all([
        supabaseClient.from("matches").select("id, date, opponent, season, team, team_category, team_gender, team_score, opponent_score").eq("organization_id", currentOrgId).gte("date", from).lte("date", to),
        supabaseClient.from("trainings").select("id, date, title, season, team, team_category, team_gender").eq("organization_id", currentOrgId).gte("date", from).lte("date", to),
        supabaseClient.from("events").select("id, date, title, season, team, team_category, team_gender").eq("organization_id", currentOrgId).gte("date", from).lte("date", to).then((r) => r, () => ({ data: [] })),
      ]);
      const real = (x) => !isExampleTeam(x.season, x.team);
      const matches = ((mRes && mRes.data) || []).filter(real);
      const trainings = ((tRes && tRes.data) || []).filter(real);
      const events = ((eRes && eRes.data) || []).filter((e) => !e.team || real(e));

      // ---- Up next ----
      const upcoming = [];
      matches.forEach((m) => { if (m.date >= today) upcoming.push({ type: "match", date: m.date, title: _t("vs {name}", { name: m.opponent || "?" }), team: m, href: "../match/match.html" }); });
      trainings.forEach((t) => { if (t.date >= today) upcoming.push({ type: "training", date: t.date, title: t.title || _t("Training"), team: t, href: "../training/training.html" }); });
      events.forEach((e) => { if (e.date >= today) upcoming.push({ type: "event", date: e.date, title: e.title || _t("Event"), team: e, href: null }); });
      upcoming.sort((a, b) => a.date.localeCompare(b.date));
      const dayDiff = (d) => Math.round((new Date(d + "T00:00:00") - new Date(today + "T00:00:00")) / 86400000);
      const whenLabel = (d) => { const n = dayDiff(d); return n === 0 ? _t("Today") : n === 1 ? _t("Tomorrow") : _t("In {n} days", { n }); };
      const kindLabel = { match: _t("Match"), training: _t("Training"), event: _t("Event") };
      const teamText = (x) => x.team ? x.team + (x.team_category || x.team_gender ? ` (${[x.team_category, x.team_gender].filter(Boolean).join(", ")})` : "") : "";
      const upEl = document.getElementById("upnext-list");
      const upId = (it) => "up:" + it.type + ":" + (it.team && it.team.id);
      const upSig = (it) => it.date + "|" + it.title;
      const paintUp = () => {
        const vis = upcoming.filter((it) => !dmHidden(upId(it), upSig(it)));
        dmAll.up = upcoming.length; dmShown.up = vis;
        upEl.innerHTML = upcoming.length === 0
          ? `<div class="un-empty">${escapeHtml(_t("Nothing scheduled in the next 30 days. Use the calendar below to add a match, training or event."))}</div>`
          : vis.length === 0
          ? `<div class="un-empty">${escapeHtml(_t("Nothing new to show."))}</div>`
          : vis.slice(0, 4).map((it) => {
              const d = new Date(it.date + "T00:00:00");
              const inner = `<div class="un-when">${escapeHtml(whenLabel(it.date))}<small>${escapeHtml(d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" }))}</small></div>
                <div class="un-main"><span data-i18n-skip>${escapeHtml(it.title)}</span><small data-i18n-skip>${escapeHtml(teamText(it.team))}</small></div>
                <span class="un-kind">${escapeHtml(kindLabel[it.type])}</span>`;
              return `<div class="dm-row">${it.href ? `<a class="un-item" href="${it.href}">${inner}</a>` : `<div class="un-item">${inner}</div>`}${dmBtn(upId(it), upSig(it))}</div>`;
            }).join("");
        dmRefreshRestore();
      };

      // ---- To do ----
      const pastTr = trainings.filter((t) => t.date < today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60);
      const pastMa = matches.filter((m) => m.date < today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60);
      const noScore = pastMa.filter((m) => m.team_score == null || m.opponent_score == null);
      const scored = pastMa.filter((m) => m.team_score != null && m.opponent_score != null);
      const [attTr, statsRes] = await Promise.all([
        pastTr.length ? supabaseClient.from("attendance").select("training_id").in("training_id", pastTr.map((t) => t.id)).then((r) => r, () => null) : Promise.resolve(null),
        scored.length ? supabaseClient.from("match_player_stats").select("match_id").in("match_id", scored.map((m) => m.id)).then((r) => r, () => null) : Promise.resolve(null),
      ]);
      const todo = [];
      if (attTr && !attTr.error) {
        const withAtt = new Set((attTr.data || []).map((r) => r.training_id));
        const n = pastTr.filter((t) => !withAtt.has(t.id)).length;
        if (n) todo.push({ id: "att", label: _t("Past trainings without attendance"), n, href: "../attendance/attendance.html" });
      }
      if (noScore.length) todo.push({ id: "score", label: _t("Matches without a final score"), n: noScore.length, href: "../match/match.html" });
      if (statsRes && !statsRes.error) {
        const withStats = new Set((statsRes.data || []).map((r) => r.match_id));
        const n = scored.filter((m) => !withStats.has(m.id)).length;
        if (n) todo.push({ id: "stats", label: _t("Matches without player stats"), n, href: "../match/match.html" });
      }
      const paintTodo = () => {
        const vis = todo.filter((t) => !dmHidden("todo:" + t.id, "", t.n));
        dmAll.todo = todo.length; dmShown.todo = vis;
        document.getElementById("todo-list").innerHTML = todo.length === 0
          ? `<div class="un-empty">${escapeHtml(_t("All caught up — nothing pending."))}</div>`
          : vis.length === 0
          ? `<div class="un-empty">${escapeHtml(_t("Nothing new to show."))}</div>`
          : vis.map((t) => `<div class="dm-row"><a class="td-item" href="${t.href}"><span>${escapeHtml(t.label)}</span><span class="td-count">${t.n}</span></a>${dmBtn("todo:" + t.id, "", t.n)}</div>`).join("");
        dmRefreshRestore();
      };
      dmRepaint.up = () => { paintUp(); paintTodo(); };
      dmRepaint.up();
      row.style.display = "";
    } catch (err) {
      console.error("loadUpNext error:", err);
      row.style.display = "none";
    }
  }

  // ============================================================================
  // 29. HEADS UP
  // Players who missed 3 or more trainings in a row, and players without an assessment in the last
  // 60 days.
  // ============================================================================


  // -----------------------------------------------------------------------
  // "Heads up" (alertas): solo la temporada actual -- (1) jugadores con 3 o
  // más entrenos seguidos sin venir (ausente o excusado), mirando los
  // últimos 90 días; (2) jugadores activos sin evaluación en 60 días (o
  // nunca), agrupados por equipo. Si una consulta falla no se muestra.
  // -----------------------------------------------------------------------
  async function loadAlerts() {
    const card = document.getElementById("alerts-card");
    if (!currentOrgId || !card) return;
    try {
      const { current } = guessSeasonOptions();
      const pad = (n) => String(n).padStart(2, "0");
      const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const now = new Date(); const today = ymd(now);
      const from90 = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90));
      const cut60 = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 60));
      const plRes = await supabaseClient.from("players").select("id, first_name, last_name, season, team, team_category, team_gender, active").eq("organization_id", currentOrgId).eq("season", current);
      const players = ((plRes && plRes.data) || []).filter((p) => p.active !== false && !isExampleTeam(p.season, p.team));
      if (!players.length) { card.style.display = "none"; return; }
      const teamText = (x) => x.team + (x.team_category || x.team_gender ? ` (${[x.team_category, x.team_gender].filter(Boolean).join(", ")})` : "");
      const alerts = [];

      // 1) rachas de ausencias
      const trRes = await supabaseClient.from("trainings").select("id, date, season, team").eq("organization_id", currentOrgId).eq("season", current).gte("date", from90).lte("date", today);
      const trainings = (trRes && trRes.data) || [];
      const dateOf = {}; trainings.forEach((t) => { dateOf[t.id] = t.date; });
      let attRows = [];
      const tids = trainings.map((t) => t.id);
      for (let i = 0; i < tids.length; i += 40) {
        const r = await supabaseClient.from("attendance").select("player_id, status, training_id").in("training_id", tids.slice(i, i + 40));
        if (r && !r.error) attRows = attRows.concat(r.data || []);
      }
      const byPlayer = {};
      attRows.forEach((a) => { if (dateOf[a.training_id]) (byPlayer[a.player_id] = byPlayer[a.player_id] || []).push({ d: dateOf[a.training_id], s: a.status }); });
      const streaks = [];
      players.forEach((p) => {
        const rows = (byPlayer[p.id] || []).filter((r) => r.s !== "coach" && r.s !== "ot").sort((a, b) => b.d.localeCompare(a.d));
        let n = 0;
        for (const r of rows) { if (r.s === "absent" || r.s === "excused") n++; else break; }
        if (n >= 3) streaks.push({ p, n });
      });
      streaks.sort((a, b) => b.n - a.n);
      streaks.slice(0, 6).forEach(({ p, n }) => alerts.push({ href: "../attendance/attendance.html", label: _t("{name} has missed the last {n} trainings in a row", { name: `${p.first_name} ${p.last_name}`, n }), sub: teamText(p), n, id: "streak:" + p.id }));
      if (streaks.length > 6) alerts.push({ href: "../attendance/attendance.html", label: _t("+ {n} more players with 3 or more missed trainings in a row", { n: streaks.length - 6 }), sub: "", n: streaks.length - 6, id: "streak-more" });

      // 2) sin evaluación en 60 días
      const ids = players.map((p) => p.id);
      let asRows = []; let asOk = true;
      for (let i = 0; i < ids.length; i += 40) {
        const r = await supabaseClient.from("player_assessments").select("player_id, date").in("player_id", ids.slice(i, i + 40));
        if (r && r.error) { asOk = false; break; }
        asRows = asRows.concat((r && r.data) || []);
      }
      if (asOk) {
        const last = {}; asRows.forEach((a) => { if (!last[a.player_id] || a.date > last[a.player_id]) last[a.player_id] = a.date; });
        const byTeam = {};
        players.forEach((p) => { if (!last[p.id] || last[p.id] < cut60) { const k = teamText(p); byTeam[k] = (byTeam[k] || 0) + 1; } });
        Object.keys(byTeam).sort().forEach((k) => alerts.push({ href: "../assessment/assessment.html", label: _t(byTeam[k] === 1 ? "{n} player without an assessment in the last 60 days" : "{n} players without an assessment in the last 60 days", { n: byTeam[k] }), sub: k, n: byTeam[k], id: "assess:" + k }));
      }

      if (!alerts.length) { dmAll.alerts = 0; dmShown.alerts = []; dmRefreshRestore(); card.style.display = "none"; return; }
      const paintAlerts = () => {
        const vis = alerts.filter((a) => !dmHidden("alert:" + a.id, "", a.n));
        dmAll.alerts = alerts.length; dmShown.alerts = vis;
        document.getElementById("alerts-list").innerHTML = vis.map((a) => `<div class="dm-row"><a class="td-item" href="${a.href}"><span><span data-i18n-skip>${escapeHtml(a.label)}</span>${a.sub ? `<small class="hint" data-i18n-skip style="display:block;">${escapeHtml(a.sub)}</small>` : ""}</span><span class="td-count">${a.n}</span></a>${dmBtn("alert:" + a.id, "", a.n)}</div>`).join("");
        card.style.display = vis.length ? "" : "none";
        dmRefreshRestore();
      };
      dmRepaint.alerts = paintAlerts;
      paintAlerts();
      return;
    } catch (err) {
      console.error("loadAlerts error:", err);
      card.style.display = "none";
    }
  }

  // ============================================================================
  // 30. RECENT ACTIVITY
  // The five latest additions, taken from several tables, with a delete button.
  // ============================================================================

  async function loadRecentActivity() {
    if (!currentOrgId) return;
    const container = document.getElementById("recent-activity-content");
    const [{ data: ex }, { data: pl }, { data: ma }, { data: tr }, { data: as_ }, evRes, coRes] = await Promise.all([
      supabaseClient.from("exercises").select("id, name, created_at").eq("organization_id", currentOrgId).order("created_at", { ascending: false }).limit(3),
      supabaseClient.from("plays").select("id, name, created_at").eq("organization_id", currentOrgId).order("created_at", { ascending: false }).limit(3),
      supabaseClient.from("matches").select("id, opponent, team, location, created_at").eq("organization_id", currentOrgId).order("created_at", { ascending: false }).limit(3),
      supabaseClient.from("trainings").select("id, title, team, created_at").eq("organization_id", currentOrgId).order("created_at", { ascending: false }).limit(3),
      supabaseClient.from("player_assessments").select("id, created_at, players(first_name, last_name)").eq("organization_id", currentOrgId).order("created_at", { ascending: false }).limit(3),
      supabaseClient.from("events").select("id, title, date, created_at").eq("organization_id", currentOrgId).order("created_at", { ascending: false }).limit(3).then((r) => r, () => ({ data: [] })),
      // Dani 2026-09-17 (ronda30-feature): "New coach joined" en Recent
      // activity. No existe una tabla/log de eventos aparte -- este feed
      // siempre fue un fabricado del lado del cliente a partir de
      // created_at de varias tablas (ver el comentario grande unas líneas
      // arriba), así que se sigue el mismo patrón con "memberships" en vez
      // de crear una tabla nueva solo para esto.
      // Limitación real, dejada a propósito: memberships no tiene una
      // columna "approved_at"/"decided_at" (a diferencia de
      // club_association_members, que sí la tiene) -- memberships.created_at
      // es el momento en que se ENVIÓ la solicitud, no en que un admin la
      // aprobó. Como hoy solo hay 2 roles posibles (admin/coach, desde
      // step55), y solo nos interesan altas ya activas, se usa esa fecha
      // como aproximación de "se unió" -- es la misma aproximación que ya
      // hace el resto de este feed (todo se ordena por created_at, no por
      // "cuándo pasó de verdad" cada cosa).
      supabaseClient.from("memberships").select("id, created_at, profiles(full_name)").eq("organization_id", currentOrgId).eq("role", "coach").eq("status", "active").order("created_at", { ascending: false }).limit(3).then((r) => r, () => ({ data: [] })),
    ]);
    const ev = (evRes && evRes.data) || [];
    const co = (coRes && coRes.data) || [];

    // "coach" no tiene tabla propia que borrar desde aquí a propósito --
    // el botón de borrado de más abajo solo se muestra para tipos con
    // ACTIVITY_TABLES[tipo] definido. Borrar una fila de "memberships"
    // saca a esa persona del club entero, así que ese botón de basura de
    // una línea no es el lugar correcto para eso (ya existe un flujo
    // propio y más explícito en Settings → miembros).
    const ACTIVITY_TABLES = { exercise: "exercises", play: "plays", match: "matches", training: "trainings", assessment: "player_assessments", event: "events" };

    const items = [];
    (ex || []).forEach((r) => items.push({ type: "exercise", title: "Exercise created", detail: r.name, at: r.created_at, id: r.id }));
    (pl || []).forEach((r) => items.push({ type: "play", title: "Play design created", detail: r.name, at: r.created_at, id: r.id }));
    (ma || []).forEach((r) => items.push({ type: "match", title: "Match added", detail: `vs ${r.opponent || "?"}${r.team ? " — " + r.team : ""}${r.location ? " · " + r.location : ""}`, at: r.created_at, id: r.id }));
    (tr || []).forEach((r) => items.push({ type: "training", title: "Training planned", detail: `${r.title || "Training"}${r.team ? " — " + r.team : ""}`, at: r.created_at, id: r.id }));
    (as_ || []).forEach((r) => items.push({ type: "assessment", title: "Assessment completed", detail: r.players ? `${r.players.first_name} ${r.players.last_name}` : "", at: r.created_at, id: r.id }));
    (ev || []).forEach((r) => items.push({ type: "event", title: "Event added", detail: r.title, at: r.created_at, id: r.id }));
    (co || []).forEach((r) => items.push({ type: "coach", title: "New coach joined", detail: (r.profiles && r.profiles.full_name) || "", at: r.created_at, id: r.id }));

    items.sort((a, b) => new Date(b.at) - new Date(a.at));
    const top = items.slice(0, 5);

    if (top.length === 0) {
      container.innerHTML = `<p class="activity-empty">Nothing yet — your recent additions will show up here.</p>`;
      return;
    }
    container.innerHTML = top.map((it) => {
      const c = ACTIVITY_COLORS[it.type] || ACTIVITY_COLORS.exercise;
      return `
      <div class="activity-row" style="align-items:center;">
        <div class="activity-icon" style="background:${c.bg}; color:${c.fg};"><svg viewBox="0 0 24 24" width="20" height="20">${ACTIVITY_ICONS[it.type] || ACTIVITY_ICONS.exercise}</svg></div>
        <div class="activity-text" style="flex:1;"><strong style="color:${c.fg};">${escapeHtml(it.title)}</strong><span>${escapeHtml(it.detail || "")}</span></div>
        <div class="activity-time">${timeAgo(it.at)}</div>
        ${ACTIVITY_TABLES[it.type] ? `<button type="button" class="activity-del-btn" data-del-table="${ACTIVITY_TABLES[it.type]}" data-del-id="${it.id}" title="Delete" style="background:none; border:none; cursor:pointer; color:#b91c1c; padding:6px; border-radius:8px; flex-shrink:0; display:inline-flex; align-items:center; justify-content:center;" onmouseover="this.style.background='#fee2e2'" onmouseout="this.style.background='none'"><svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M18 7l-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7"/></svg></button>` : ""}
      </div>
    `;
    }).join("");

    container.querySelectorAll(".activity-del-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!await pivotConfirm("Are you sure you want to delete this? It'll also disappear from its module and from the calendar (if it had a date).")) return;
        try {
          const { error } = await supabaseClient.from(btn.dataset.delTable).delete().eq("id", btn.dataset.delId);
          if (error) throw error;
          loadRecentActivity();
          loadCalendar();
          showMessage("Deleted.", "success");
        } catch (err) {
          showMessage(err.message || "Couldn't delete that.", "error");
        }
      });
    });
  }

  // ============================================================================
  // 31. PLATFORM NUMBERS
  // Totals of all of PlayPivot, only for the platform admin.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Panel global -- visible UNIQUEMENT pour toi (is_platform_controller).
  // Chiffres sur TOUT PlayPivot, sans filtre de club -- juste pour regarder,
  // aucun droit d'édition n'est donné par ça.
  // -----------------------------------------------------------------------
  async function loadPlatformStats() {
    if (!isPlatformController) return;

    // 2026-09-17: contaba TODOS los clubes, incluidos los desactivados con
    // "Remove whole club" (is_active=false) -- por eso el número aquí no
    // cuadraba con la tabla de abajo (loadAdminClubsTable), que sí filtra
    // is_active=true. Mismo filtro aquí para que ambos cuenten lo mismo.
    const { count: orgCount } = await supabaseClient.from("organizations").select("id", { count: "exact", head: true }).eq("is_active", true);
    document.getElementById("pstat-orgs").textContent = orgCount ?? 0;

    // Même exclusion des données d'exemple (Bulls/Celtics) qu'au niveau
    // d'un club -- sinon le total plateforme comptait les exemples de
    // TOUS les clubes qui en ont chargé, pas juste le tien.
    const [{ data: playerRows }, { data: teamRows }] = await Promise.all([
      pivotFetchAll((o) => supabaseClient.from("players").select("id, team, season, team_category, team_gender", o)),
      pivotFetchAll((o) => supabaseClient.from("teams").select("season, team, team_category, team_gender", o)),
    ]);
    const realPlayers = (playerRows || []).filter((p) => !isExampleTeam(p.season, p.team));
    document.getElementById("pstat-players").textContent = realPlayers.length;

    // Teams -- mismo criterio que el resumen por club (team+categoría+género
    // son una entidad distinta, no solo el nombre), sobre los mismos
    // realPlayers de arriba, para que "Teams" cuente sobre el mismo universo
    // que "Players" aquí al lado.
    // 2026-09-30 (Dani, mismo hallazgo que loadStats()/loadAdminClubsTable():
    // un equipo recién creado sin jugadores todavía no contaba en ningún
    // sitio): mergeTeamRows junta `players` con la tabla `teams` de verdad.
    const realTeamRows = mergeTeamRows(realPlayers, teamRows).filter((r) => !isExampleTeam(r.season, r.team));
    document.getElementById("pstat-teams").textContent = new Set(realTeamRows.map((r) => `${r.season}|${teamRosterKey(r.team, r.team_category, r.team_gender)}`)).size;

    const realPlayerIds = new Set(realPlayers.map((p) => p.id));
    const { data: assessmentRows } = await pivotFetchAll((o) => supabaseClient.from("player_assessments").select("id, player_id", o));
    document.getElementById("pstat-assessments").textContent = (assessmentRows || []).filter((a) => realPlayerIds.has(a.player_id)).length;

    const { count: exerciseCount } = await supabaseClient.from("exercises").select("id", { count: "exact", head: true });
    document.getElementById("pstat-exercises").textContent = exerciseCount ?? 0;

    const { count: playCount } = await supabaseClient.from("plays").select("id", { count: "exact", head: true });
    document.getElementById("pstat-plays").textContent = playCount ?? 0;

    const { count: trainingCount } = await supabaseClient.from("trainings").select("id", { count: "exact", head: true });
    document.getElementById("pstat-trainings").textContent = trainingCount ?? 0;

    const { count: matchCount } = await supabaseClient.from("matches").select("id", { count: "exact", head: true });
    document.getElementById("pstat-matches").textContent = matchCount ?? 0;

    const { count: userCount } = await supabaseClient.from("profiles").select("id", { count: "exact", head: true });
    document.getElementById("pstat-users").textContent = userCount ?? 0;

    // "En ligne" = vu il y a moins de 3 minutes -- chaque page qui
    // reste ouverte envoie un signe de vie toutes les minutes (voir
    // sendHeartbeat plus bas), donc 3 minutes laisse de la marge sans
    // non plus compter quelqu'un qui a fermé l'onglet depuis longtemps.
    const threeMinAgo = new Date(Date.now() - 3 * 60 * 1000).toISOString();
    const { count: onlineCount } = await supabaseClient.from("profiles").select("id", { count: "exact", head: true }).gte("last_seen", threeMinAgo);
    document.getElementById("pstat-online").textContent = onlineCount ?? 0;
  }

  // ============================================================================
  // 32. LAST SEEN
  // Tells the database, every minute, that this user is active.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Signe de vie -- une simple mise à jour de last_seen, pour pouvoir
  // estimer "qui est en ligne" sans avoir besoin de websockets/presence.
  // Tout le monde l'envoie (pas seulement toi) pour que le compte ait
  // un sens à l'échelle de la plateforme.
  // -----------------------------------------------------------------------
  async function sendHeartbeat() {
    if (!currentUserId) return;
    try { await supabaseClient.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", currentUserId); }
    catch (e) { /* pas grave si ça rate une fois, on réessaie dans 60s */ }
  }

  // ============================================================================
  // 33. EXAMPLE TEAMS
  // Not used any more: no button on this page calls these functions (see docs/UNUSED.md).
  // ============================================================================

  // -----------------------------------------------------------------------
  // EXAMPLE_TEAMS/ALL_EXAMPLE_TEAMS/makeExampleRatings/etc. viennent de
  // example-data.js (fichier partagé, même exemple que Roster/Training).
  // -----------------------------------------------------------------------

  async function loadExampleTeam(key) {
    const ex = EXAMPLE_TEAMS[key];
    if (!currentOrgId) { showMessage("Join or create a club first.", "error"); return; }
    if (!await pivotConfirm(`Add ${ex.players.length} example players (${ex.team}, ${ex.season}), plus a sample assessment for each, to your club?`)) return;
    try {
      // on retire d'abord toute donnée d'exemple déjà là (au cas où on a
      // déjà cliqué avant) -- comme ça, ce bouton ne peut jamais dupliquer
      const { error: cleanupError } = await supabaseClient
        .from("players").delete()
        .eq("organization_id", currentOrgId).eq("season", ex.season).eq("team", ex.team);
      if (cleanupError) throw cleanupError;

      const rows = ex.players.map((p) => ({ ...p, organization_id: currentOrgId, season: ex.season, team: ex.team }));
      const { data: inserted, error } = await supabaseClient.from("players").insert(rows).select("id, last_name");
      if (error) throw error;

      const assessmentRows = (inserted || []).map((p) => {
        const [center, spread] = ex.patterns[p.last_name] || DEFAULT_PATTERN;
        return {
          organization_id: currentOrgId,
          player_id: p.id,
          date: ex.date,
          ratings: makeExampleRatings(center, spread),
          positive_points: "Example assessment, for demo purposes.",
        };
      });
      const { error: assessError } = await supabaseClient.from("player_assessments").insert(assessmentRows);
      if (assessError) throw assessError;

      showMessage(`${ex.players.length} example players and assessments added — see them in Roster and Player assessment.`, "success");
      await loadStats();
    } catch (err) {
      showMessage(err.message || "Couldn't load the example data.", "error");
    }
  }

  async function removeExampleTeam(key) {
    const ex = EXAMPLE_TEAMS[key];
    if (!currentOrgId) return;
    if (!await pivotConfirm(`Remove ${ex.team} (${ex.season}) and all its data? Can't be undone.`)) return;
    try {
      const { error } = await supabaseClient
        .from("players").delete()
        .eq("organization_id", currentOrgId).eq("season", ex.season).eq("team", ex.team);
      if (error) throw error;
      showMessage("Example data removed.", "success");
      await loadStats();
    } catch (err) {
      showMessage(err.message || "Couldn't remove that.", "error");
    }
  }

  // ============================================================================
  // 34. WELCOME WINDOW, LOG OUT AND PAGE START
  // Closes the welcome text, logs out, and starts the page in order: session, club, terms, content.
  // ============================================================================

  // La tarjeta de datos de ejemplo (Chicago Bulls) se quitó del Dashboard
  // por ahora, a petición de Dani -- sigue disponible en Roster/Assessment/
  // Training si alguien la necesita para probar la plataforma.


  document.getElementById("onboard-close-btn").addEventListener("click", async () => {
    document.getElementById("onboard-overlay").style.display = "none";
    if (currentUserId) {
      try { await supabaseClient.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", currentUserId); }
      catch (e) { /* si ça rate, on retentera à la prochaine connexion -- pas grave */ }
    }
  });

  els.logoutBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  async function init() {
   try {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    currentUserId = data.session.user.id;
    sendHeartbeat();
    setInterval(sendHeartbeat, 60000);

    renderModulesGrid("modules-grid", linkForModule);
    checkOpenClubActionParam();
    // Terminer une création/demande de club en attente AVANT de vérifier
    // si on appartient déjà à un club -- sinon on vérifie trop tôt et ça
    // affiche à tort "pas encore membre" alors que le club vient d'être créé.
    await completePendingClubAction();
    await completePendingTermsAccept(data.session.user.id);
    await ensureCurrentTerms(data.session.user.id);
    const orgId = await loadMyOrganization(data.session.user);
    if (orgId) {
      await loadPendingRequestsForAdmin();
      await loadStats();
      await loadCalendar();
      await loadRecentActivity();
      await loadUpNext();
      await loadAlerts();
      await loadGettingStarted();
      renderNews();
    }
    await loadPlatformStats();
    await loadMessagesWidget();
   } catch (err) {
    console.error("init error:", err);
    els.msg.textContent = "⚠ Something went wrong loading the Dashboard: " + (err.message || String(err));
    els.msg.className = "msg error";
    els.msg.style.display = "block";
   }
  }
  init();
