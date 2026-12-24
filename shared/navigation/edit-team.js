/*
 * shared/navigation/edit-team.js
 *
 * "Edit team" dialog (name, category, gender, logo), the only copy for every module. A team has no id
 * of its own: its name is stored in many tables, so a change must reach ALL of them. If a new table
 * stores a team, add it here.
 *
 * Contents of this file (search for the title):
 *   1. Safety checks
 *   2. Changing the team everywhere
 *   3. The dialog
 */
// PlayPivot — «Editar equipo»: nombre, categoría, género y logo. ÚNICA copia para todos los módulos.
// Necesita team-tree.js (opciones, logo) y pivot-dialog/i18n como el resto de la página.
//
// pivotOpenEditTeamDialog({ client, orgId, team: { season, team, category, gender }, onSaved: async (equipoNuevo) => {} })
//
// El equipo no tiene un identificador propio: cada tabla guarda su nombre, temporada, categoría y género.
// Por eso, al cambiarlo hay que cambiarlo en TODAS (si una tabla nueva guarda el equipo, añádela aquí).
(function () {
  const t = (s, v) => (window._t ? window._t(s, v) : s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const by = (q, col, v) => (v ? q.eq(col, v) : q.is(col, null));
  const keyOf = (season, team, cat, gen) => JSON.stringify([season, team, cat || "", gen || ""]);

  // ============================================================================
  // 1. SAFETY CHECKS
  // Refuses a change that would mix two teams, because they could not be separated again.
  // ============================================================================

  // ¿Se mezclaría con otro equipo que ya existe? Una vez mezclados no hay forma de separarlos.
  async function wouldMerge(client, orgId, from, to) {
    const names = [...new Set([from.team, to.team])], moved = new Set(), still = new Set();
    for (const table of ["teams", "players"]) {
      const { data, error } = await client.from(table).select("season, team, team_category, team_gender").eq("organization_id", orgId).in("team", names);
      if (error) throw error;
      (data || []).forEach((r) => {
        const own = r.team === from.team, exact = own && r.season === from.season && (r.team_category || "") === from.category && (r.team_gender || "") === from.gender;
        const moves = own && (to.team !== from.team || exact);
        if (moves) moved.add(keyOf(r.season, to.team, exact ? to.category : r.team_category, exact ? to.gender : r.team_gender));
        else still.add(keyOf(r.season, r.team, r.team_category, r.team_gender));
      });
    }
    return [...moved].some((k) => still.has(k));
  }

  // Tablas en las que a veces no se tiene permiso: la base no da error, simplemente no cambia nada. Se comprueba, para no dejar a nadie atrás.
  async function guarded(client, table, patch, where) {
    const found = await where(client.from(table).select("id"));
    if (found.error) { if (table === "season_objectives" && ["42P01", "PGRST205"].includes(found.error.code)) return; throw found.error; }
    if (!found.data || !found.data.length) return;
    const done = await where(client.from(table).update(patch)).select("id");
    if (done.error) throw done.error;
    if (!done.data || done.data.length < found.data.length) throw new Error(t("Only a club admin can change this team: it has coaches or season objectives assigned to it."));
  }
  async function plain(client, table, patch, where) { const { error } = await where(client.from(table).update(patch)); if (error) throw error; }

  // ============================================================================
  // 2. CHANGING THE TEAM EVERYWHERE
  // Updates every table and reports what could not be changed.
  // ============================================================================

  // Primero lo que puede ser rechazado por permisos; jugadores y equipo, al final.
  async function updateTeam(client, orgId, from, to) {
    if (to.category !== from.category || to.gender !== from.gender) { // solo esta temporada y este equipo
      const patch = { team_category: to.category || null, team_gender: to.gender || null };
      const exact = (q) => by(by(q.eq("organization_id", orgId).eq("season", from.season).eq("team", from.team), "team_category", from.category), "team_gender", from.gender);
      // Un entrenador asignado sin categoría ni género ya abarca cualquiera: no hay nada que cambiarle.
      if (from.category || from.gender) await guarded(client, "memberships", patch, (q) => by(by(q.eq("organization_id", orgId).eq("team_season", from.season).eq("team_name", from.team), "team_category", from.category), "team_gender", from.gender));
      await guarded(client, "season_objectives", patch, exact);
      for (const table of ["matches", "trainings", "events", "players", "teams"]) await plain(client, table, patch, exact); // las jugadas se buscan solo por nombre de equipo
    }
    if (to.team !== from.team) { // el nombre se mantiene entre años: todas las temporadas y categorías
      await guarded(client, "memberships", { team_name: to.team }, (q) => q.eq("organization_id", orgId).eq("team_name", from.team));
      const all = (q) => q.eq("organization_id", orgId).eq("team", from.team);
      await guarded(client, "season_objectives", { team: to.team }, all);
      for (const table of ["matches", "trainings", "events", "plays", "players", "teams"]) await plain(client, table, { team: to.team }, all);
    }
  }

  // ============================================================================
  // 3. THE DIALOG
  // Shows the form and saves.
  // ============================================================================

  window.pivotOpenEditTeamDialog = function ({ client, orgId, team: current, onSaved }) {
    const from = { season: current.season, team: current.team, category: current.category || "", gender: current.gender || "" };
    // Un valor que no esté en la lista (o vacío) se conserva como opción: si no, guardar lo cambiaría sin avisar.
    const options = (list, value) => (list.includes(value) ? list : [value, ...list]);
    const label = "display:block; font-size:13px; font-weight:600; color:var(--muted); margin-bottom:4px;", field = "width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; margin-bottom:14px; font-size:14px;";
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div style="background:var(--card); border-radius:12px; max-width:380px; width:100%; padding:24px 26px;">
        <h3 style="margin:0 0 16px; font-size:17px;">Edit team</h3>
        <label style="${label}">Team name</label>
        <input id="edit-team-name" type="text" value="${esc(from.team)}" style="${field} box-sizing:border-box;" />
        <label style="${label}">Category</label>
        <select id="edit-team-category" style="${field}">
          ${options(TEAM_CATEGORY_OPTIONS, from.category).map((c) => `<option value="${esc(c)}" ${c === from.category ? "selected" : ""}>${esc(c) || "No category"}</option>`).join("")}
        </select>
        <label style="${label}">Gender</label>
        <select id="edit-team-gender" style="${field}">
          ${options(TEAM_GENDER_OPTIONS, from.gender).map((g) => `<option value="${esc(g)}" ${g === from.gender ? "selected" : ""}>${esc(g) || "—"}</option>`).join("")}
        </select>
        <label style="${label}">Team logo (optional)</label>
        <p style="margin:0 0 6px; font-size:11.5px; color:var(--muted);">Leave empty to keep the current one. No logo of its own? Shows a plain ball icon.</p>
        <p style="margin:0 0 6px; font-size:11.5px; color:var(--muted);">Any PNG, JPG or WebP works — we'll crop it to a square and try to remove a plain background automatically. For best results, use a square-ish image with a plain, solid-colored background (a busy photo background won't get removed cleanly). If you'd rather remove the background yourself first, <a href="https://www.remove.bg" target="_blank" rel="noopener" style="color:var(--accent-deep);">remove.bg</a> is a quick free option.</p>
        <input id="edit-team-logo" type="file" accept="image/png,image/jpeg,image/webp" style="width:100%; font-size:13px; margin-bottom:18px;" />
        <p id="edit-team-error" style="display:none; margin:0 0 10px; font-size:12.5px; color:#991b1b;"></p>
        <div style="display:flex; gap:8px; justify-content:flex-end;">
          <button id="edit-team-cancel" style="padding:9px 16px; border-radius:6px; font-size:13.5px; font-weight:600; border:1px solid var(--line); background:none; color:var(--ink); cursor:pointer;">Cancel</button>
          <button id="edit-team-save" style="padding:9px 16px; border-radius:6px; font-size:13.5px; font-weight:600; border:none; background:var(--accent); color:#fff; cursor:pointer;">Save</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const $ = (id) => overlay.querySelector("#" + id), errorEl = $("edit-team-error"), saveBtn = $("edit-team-save");
    const fail = (msg) => { errorEl.textContent = msg; errorEl.style.display = "block"; saveBtn.disabled = false; saveBtn.textContent = "Save"; };
    let started = null; // destino de un cambio que se quedó a medias: al reintentar, sus propias filas ya movidas no son «otro equipo»
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
    $("edit-team-cancel").addEventListener("click", () => overlay.remove());

    saveBtn.addEventListener("click", async () => {
      if (saveBtn.disabled) return;
      const to = { season: from.season, team: $("edit-team-name").value.trim(), category: $("edit-team-category").value, gender: $("edit-team-gender").value };
      if (!to.team) { fail(t("Team name can't be empty.")); return; }
      const logo = $("edit-team-logo").files[0];
      if (logo && logo.size > 8 * 1024 * 1024) { fail(t("That image is over 8 MB — pick a smaller one.")); return; }
      saveBtn.disabled = true; saveBtn.textContent = "Saving…"; errorEl.style.display = "none";
      try {
        const target = JSON.stringify(to);
        if (started !== target && await wouldMerge(client, orgId, from, to)) { fail(t("Another team already has that name, category and gender in the same season. Saving would mix the two teams, so nothing was changed.")); return; }
        started = target;
        await updateTeam(client, orgId, from, to);
        if (logo) {
          const blob = await fileToSquareLogoBlob(logo, 400);
          const { error } = await client.storage.from("logos").upload(`${orgId}/teams/${encodeURIComponent(to.team)}.png`, blob, { upsert: true, contentType: "image/webp" });
          if (error) throw error;
        }
        try { localStorage.setItem(`pivot-roster-last-${orgId}`, JSON.stringify({ season: to.season, team: to.team, category: to.category, gender: to.gender })); } catch (e) { /* sin almacenamiento: no pasa nada */ }
        overlay.remove();
        await onSaved(to);
      } catch (err) {
        fail(err.message || t("Couldn't save those changes."));
      }
    });
  };
})();
