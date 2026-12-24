/*
 * modules/help/help-page.js
 *
 * Code of the Help page itself: the menu, the user's name and club, and the session check. The Help
 * search, cards and guided tours are in help.js.
 */
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  let isPlatformController = false;
  let currentOrgId = null;
  let currentUserId = null;
  // Los widgets de la topbar (sidebar-widgets.js) avisan de errores con esto; aquí no hay barra de mensajes.
  function showMessage(text, type) { if (type === "error") console.error(text); }

  async function loadSidebarIdentity() {
    const { data: userData } = await supabaseClient.auth.getUser();
    const { data: profRow } = await supabaseClient.from("profiles").select("full_name, is_platform_controller").eq("id", userData.user.id).maybeSingle();
    currentUserId = userData.user.id;
    isPlatformController = !!(profRow && profRow.is_platform_controller);
    pivotUpdateSidebarUser((profRow && profRow.full_name) || userData.user.email, isPlatformController ? "Platform admin" : null);

    // Dani, 2026-09-30 ("de nuevo salen los pinches carnales" / "aparecen en
    // otros clubes"): faltaba .eq("user_id", ...) aquí -- ver el mismo
    // comentario en assessment.html/loadMyOrganization. Sin este filtro, un
    // platform controller recibía aquí la fila de CUALQUIER club de la
    // plataforma, no solo los suyos.
    const { data } = await supabaseClient
      .from("memberships")
      .select("organization_id, role, status, team_season, team_name, organizations(name, is_active)")
      .eq("status", "active")
      .eq("user_id", userData.user.id);

    const chosen = await pivotResolveActiveOrg(data, { isPlatformController, supabaseClient });
    await pivotRenderOrgSwitcher("org-switcher", data, chosen ? chosen.organization_id : null, { isPlatformController, supabaseClient });
    currentOrgId = chosen ? chosen.organization_id : null;
    if (chosen && !isPlatformController) pivotUpdateSidebarUser(null, chosen.role === "admin" ? "Club admin" : "Coach");
  }

  document.getElementById("logout-btn").addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    await loadSidebarIdentity();
    pivotInitTopbarWidgets();
  }
  init();
