/*
 * modules/legal/legal-architecture.js
 *
 * Internal legal reference. The only live part is the table of who accepted the terms and when,
 * visible to the platform admin.
 */
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  function escapeHtml(s) { const d = document.createElement("div"); d.textContent = s ?? ""; return d.innerHTML; }

  async function loadAcceptances() {
    const tbody = document.getElementById("acceptances-tbody");
    // Dos consultas en vez de "profiles(full_name)" incrustado: terms_acceptances.user_id apunta a auth.users, no a profiles,
    // así que PostgREST no encuentra la relación y la consulta única fallaba siempre.
    const { data, error } = await supabaseClient
      .from("terms_acceptances")
      .select("user_id, terms_version, accepted_at")
      .order("accepted_at", { ascending: false });
    if (!error && data && data.length) {
      const ids = [...new Set(data.map((r) => r.user_id).filter(Boolean))];
      const pr = ids.length ? await supabaseClient.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
      const names = {}; (pr.data || []).forEach((p) => { names[p.id] = p.full_name; });
      data.forEach((r) => { r.profiles = { full_name: names[r.user_id] || null }; });
    }
    if (error) {
      tbody.innerHTML = `<tr><td colspan="3" style="color:#991b1b;">Couldn't load this — you probably need to be the platform admin to see it. (${escapeHtml(error.message)})</td></tr>`;
      return;
    }
    if (!data || data.length === 0) { tbody.innerHTML = '<tr><td colspan="3" style="color:var(--muted); font-style:italic;">No acceptances logged yet.</td></tr>'; return; }
    tbody.innerHTML = data.map((r) => `
      <tr>
        <td>${escapeHtml((r.profiles && r.profiles.full_name) || "—")}</td>
        <td>${escapeHtml(r.terms_version)}</td>
        <td>${new Date(r.accepted_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}</td>
      </tr>
    `).join("");
  }

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    await loadAcceptances();
  }
  init();
