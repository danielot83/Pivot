/*
 * shared/player-card/player-private.js
 *
 * The locked part of the player card: photo, AVS number, address and e-mail. It opens only after a double check:
 * an admin of the whole club turns it on, and then each coach reads and accepts the notice. The database repeats
 * the check (step103), so hiding a button is never the only lock. If step103 has not been run, nothing is shown.
 * The photo is cut to a small square here, which also removes the place and date the camera wrote in it.
 * The licence number can be edited here too, but it is the one of the roster (players.license_number), not a copy.
 * With step105 the database also asks, once a day on each device, for a code from the phone (phone-code.js).
 * Needs team-tree.js (picture) and core/phone-code.js.
 *
 * Contents of this file (search for the title):
 *   1. Notice to accept
 *   2. Checks and photo
 *   3. The section of the card
 */

// ============================================================================
// 1. NOTICE TO ACCEPT
// Change the version when the text changes: it is saved with each acceptance.
// ============================================================================
const PIVOT_PRIVATE_VERSION = "2026-12-25";

function pivotPrivateNotice(turnOn) {
  return new Promise((resolve) => {
    const e = escapeHtml, ov = document.createElement("div"), before = document.activeElement;
    ov.className = "pc-overlay pc-notice"; ov.id = "pp-notice"; ov.setAttribute("data-i18n-skip", "");
    const points = [
      ["These are data about minors", "The Swiss data protection act applies. Keep only what you really need and only for as long as you need it. The parents must know about it and agree, and so must the player if old enough to understand."],
      ["Who does what", "The club decides which data to keep, asks for the permission and answers to the families. PlayPivot provides the app and controls who can open the data. Supabase stores them on its servers, as PlayPivot's provider. PlayPivot does not check what you enter."],
      ["How they are protected and who sees them", "Supabase is a company in the United States. The data travel encrypted. In the app, only the admins and coaches of this player's team who accept this notice can open them. Whoever manages the PlayPivot database could technically reach them."],
      ["AVS number", "The law limits its use. Enter it only if an official procedure asks you for it."],
      ["If something goes wrong", "Tell your club and PlayPivot at once. If the risk for the people is high, the club must inform the federal data protection commissioner."],
    ];
    const links = [
      [pivotUrl("privacy.html"), "PlayPivot privacy and terms"], ["https://www.fedlex.admin.ch/eli/cc/2022/491/", "Swiss data protection act"],
      ["https://www.edoeb.admin.ch/", "Federal data protection commissioner"], ["https://supabase.com/docs/guides/security/gdpr-compliance", "Data protection at Supabase"],
    ];
    ov.innerHTML = `<div class="pc-modal" role="dialog" aria-modal="true" aria-label="${e(_t("Before you open personal data"))}"><div class="pc-sheet">
      <h2>🔒 ${e(_t("Before you open personal data"))}</h2>
      ${turnOn ? `<p class="pc-note"><b>${e(_t("You are the club admin: if you accept, this is turned on for the whole club. Each coach will then have to accept too."))}</b></p>` : ""}
      ${points.map(([t, x]) => `<h3>${e(_t(t))}</h3><p class="pc-note">${e(_t(x))}</p>`).join("")}
      <p class="pc-links">${links.map(([u, t]) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${e(_t(t))} ↗</a>`).join("")}</p>
      <label class="pc-check"><input type="checkbox"> <span>${e(_t("I have read this, and I answer for the data I enter."))}</span></label>
      <label class="pc-check"><input type="checkbox"> <span>${e(_t("The club has the parents' permission to keep these data."))}</span></label>
      <div class="pc-actions"><button type="button" class="btn btn-secondary" id="pp-no">${e(_t("Cancel"))}</button><button type="button" class="btn btn-primary" id="pp-yes" disabled>${e(_t("Accept and open"))}</button></div>
    </div></div>`;
    const end = (v) => { document.removeEventListener("keydown", onKey, true); ov.remove(); if (before && before.isConnected) before.focus({ preventScroll: true }); resolve(v); };
    const onKey = (ev) => { if (ev.key === "Escape") { ev.stopPropagation(); end(false); } };
    document.addEventListener("keydown", onKey, true);
    const boxes = [...ov.querySelectorAll(".pc-check input")], yes = ov.querySelector("#pp-yes");
    boxes.forEach((b) => b.addEventListener("change", () => { yes.disabled = !boxes.every((x) => x.checked); }));
    yes.addEventListener("click", () => end(true));
    ov.querySelector("#pp-no").addEventListener("click", () => end(false));
    document.body.appendChild(ov);
    boxes[0].focus({ preventScroll: true });
  });
}

// ============================================================================
// 2. CHECKS AND PHOTO
// ============================================================================
// AVS: 13 digits that start with 756; the last one is worked out from the others, so a typing mistake is seen.
function pivotAvsDigits(text) {
  const d = String(text || "").replace(/[\s.\-]/g, "");
  if (!/^756\d{10}$/.test(d)) return null;
  const sum = [...d.slice(0, 12)].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(d[12]) ? d : null;
}
const pivotAvsShow = (d) => (d ? d.replace(/^(\d{3})(\d{4})(\d{4})(\d{2})$/, "$1.$2.$3.$4") : "");

// Same square of 400 as the logos (team-tree.js), a little above the middle because of the faces. The background is
// not removed as in a logo: it would also take hair or a shirt of the same colour.
async function pivotSmallPhoto(file) {
  const c = await pivotSquareCanvas(file, 400, 1 / 3), g = c.getContext("2d");
  g.globalCompositeOperation = "destination-over"; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  for (const q of [0.85, 0.7, 0.5]) { const out = c.toDataURL("image/jpeg", q); if (out.length <= 150000) return out; }
  return null;
}
const PIVOT_PERSON_ICON = `<svg viewBox="0 0 24 24" width="64" height="64" stroke="var(--accent)" fill="none" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4 21c.6-4.4 3.8-6.5 8-6.5s7.4 2.1 8 6.5"/></svg>`;

// What goes into the PDF, only when the person ticks it.
function pivotPrivatePart(d) {
  return d ? { id: "private", title: _t("Personal data"), notes: [[_t("AVS number"), pivotAvsShow(d.avs_number)], [_t("Address"), d.address], [_t("E-mail"), d.email]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`) } : null;
}

// ============================================================================
// 3. THE SECTION OF THE CARD
// box: where it is drawn. player: its row. onData(data or null): tells the card whether there is something for
// the PDF. onLicense(): the licence number of the player has changed.
// ============================================================================
function pivotPrivateSection(box, player, onData, onLicense) {
  const playerId = player.id, me = { data: null }, e = escapeHtml, title = `<h3>🔒 ${e(_t("Personal data"))}</h3>`;
  const table = () => supabaseClient.from("player_private");
  const say = (text) => { const m = box.querySelector(".pc-error"); if (m) m.textContent = text; };
  const setData = (d) => { me.data = d; onData(d); };

  const closed = (status) => {
    box.innerHTML = title + (status === "needs_admin"
      ? `<p class="pc-note">${e(_t("Photo, AVS number, address and e-mail. An admin of the whole club has to turn this part on first."))}</p>`
      : `<p class="pc-note">${e(_t("Photo, AVS number, address and e-mail. They open after reading and accepting a notice."))}</p><p><button type="button" class="btn btn-secondary" id="pp-open">${e(_t("Read and open"))}</button></p><p class="pc-error" role="alert"></p>`);
    const open = box.querySelector("#pp-open");
    if (open) open.addEventListener("click", async () => {
      if (!(await pivotPrivateNotice(status === "turn_on"))) return;
      open.disabled = true;
      const { data, error } = await supabaseClient.rpc("accept_private_data", { p_player: playerId, p_version: PIVOT_PRIVATE_VERSION });
      open.disabled = false;
      if (error || !["open", "code"].includes(data)) { say(_t("Couldn't save that — try again.")); return; }
      if (data === "code") { locked(); unlock(); } else read();
    });
  };

  // Accepted, but without a code from the phone in the last day
  const locked = () => {
    box.innerHTML = title + `<p class="pc-note">${e(_t("Photo, AVS number, address and e-mail. To open them you need a code from your phone, once a day."))}</p><p><button type="button" class="btn btn-secondary" id="pp-code">${e(_t("Open with the code"))}</button></p><p class="pc-error" role="alert"></p>`;
    box.querySelector("#pp-code").addEventListener("click", unlock);
  };
  const unlock = async () => {
    if (!(await pivotPhoneCode()) || !box.isConnected) return;
    const { data: status, error } = await supabaseClient.rpc("private_data_access", { p_player: playerId });
    if (!error && status === "open") read();
    else say(_t("The code is right, but this part didn't open. Log out, log in and try again."));
  };

  const show = () => {
    const d = me.data;
    const facts = [[_t("License #"), player.license_number], ...(d ? [[_t("AVS number"), pivotAvsShow(d.avs_number)], [_t("Address"), d.address], [_t("E-mail"), d.email]] : [])].filter(([, v]) => v);
    box.innerHTML = title + (d || facts.length ? `<div class="pc-person">${d && d.photo ? `<img id="pp-photo" alt="${e(_t("Photo of the player"))}">` : ""}<div class="pc-facts">${facts.map(([k, v]) => `<div><small>${e(k)}</small>${e(v)}</div>`).join("")}</div></div>` : `<p class="pc-note">${e(_t("Nothing entered yet."))}</p>`)
      + `<p class="pc-actions"><button type="button" class="btn btn-secondary" id="pp-edit">${e(_t(d ? "Edit" : "Add photo and data"))}</button>${d ? `<button type="button" class="btn btn-secondary" id="pp-delete">${e(_t("Delete personal data"))}</button>` : ""}</p><p class="pc-error" role="alert"></p>`;
    if (d && d.photo) box.querySelector("#pp-photo").src = d.photo;
    box.querySelector("#pp-edit").addEventListener("click", edit);
    const del = box.querySelector("#pp-delete");
    if (del) del.addEventListener("click", async () => {
      if (!(await pivotConfirm(_t("Delete the photo, AVS number, address and e-mail of this player? This can't be undone."), { danger: true }))) return;
      const { data, error } = await table().delete().eq("player_id", playerId).select("player_id");
      if (error || !data || !data.length) { say(_t("Couldn't delete that — try again.")); return; }
      setData(null); show();
    });
  };

  const edit = () => {
    const d = me.data || {}; let photo = d.photo || null;
    box.innerHTML = title + `<div class="pc-person"><div class="pc-photo"><div class="pc-frame" id="pp-frame"></div><label class="btn btn-secondary pc-file">${e(_t("Choose a photo"))}<input type="file" id="pp-file" accept="image/png,image/jpeg,image/webp"></label> <button type="button" class="btn btn-secondary" id="pp-nophoto">${e(_t("Remove the photo"))}</button><p class="pc-note">${e(_t("PNG, JPG or WebP. We crop it to a square and make it smaller for you."))}</p></div>
      <div class="pc-form"><label>${e(_t("License #"))}<input id="pp-license" maxlength="60" autocomplete="off"></label><label>${e(_t("AVS number"))}<input id="pp-avs" inputmode="numeric" maxlength="20" autocomplete="off" placeholder="756.0000.0000.00"></label><label>${e(_t("Address"))}<textarea id="pp-address" rows="2" maxlength="300" autocomplete="off"></textarea></label><label>${e(_t("E-mail"))}<input id="pp-email" type="email" maxlength="200" autocomplete="off"></label></div></div>
      <p class="pc-actions"><button type="button" class="btn btn-secondary" id="pp-cancel">${e(_t("Cancel"))}</button><button type="button" class="btn btn-primary" id="pp-save">${e(_t("Save"))}</button></p><p class="pc-error" role="alert"></p>`;
    const q = (id) => box.querySelector("#pp-" + id);
    const drawPhoto = () => {
      q("nophoto").hidden = !photo; q("frame").innerHTML = photo ? `<img id="pp-photo" alt="${e(_t("Photo of the player"))}">` : PIVOT_PERSON_ICON;
      if (photo) q("photo").src = photo;
    };
    q("license").value = player.license_number || "";
    q("avs").value = pivotAvsShow(d.avs_number); q("address").value = d.address || ""; q("email").value = d.email || ""; drawPhoto();
    q("file").addEventListener("change", async () => {
      const f = q("file").files[0]; if (!f) return;
      if (f.size > 8 * 1024 * 1024) { say(_t("That image is over 8 MB — pick a smaller one.")); return; }
      let small = null; try { small = await pivotSmallPhoto(f); } catch (err) { console.warn("Photo:", err); }
      if (!box.querySelector("#pp-save")) return;
      if (!small) { say(_t("This file can't be read as a photo — try a JPG or PNG.")); return; }
      photo = small; say(""); drawPhoto();
    });
    q("nophoto").addEventListener("click", () => { photo = null; q("file").value = ""; drawPhoto(); });
    q("cancel").addEventListener("click", show);
    q("save").addEventListener("click", async () => {
      const avs = q("avs").value.trim(), email = q("email").value.trim(), address = q("address").value.trim(), license = q("license").value.trim() || null;
      if (avs && !pivotAvsDigits(avs)) { say(_t("This AVS number is not right — check the 13 digits.")); return; }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say(_t("This e-mail is not right.")); return; }
      const row = { player_id: playerId, avs_number: avs ? pivotAvsDigits(avs) : null, address: address || null, email: email || null, photo, updated_at: new Date().toISOString() };
      const failed = () => { q("save").disabled = false; say(_t("Couldn't save that — try again.")); };
      q("save").disabled = true;
      if (license !== (player.license_number || null)) {
        const { data, error } = await supabaseClient.from("players").update({ license_number: license }).eq("id", playerId).eq("organization_id", player.organization_id).select("id");
        if (error || !data || !data.length) { failed(); return; }
        player.license_number = license; onLicense();
      }
      const any = row.avs_number || row.address || row.email || row.photo;
      if (any || me.data) { const { error } = await table().upsert(row); if (error) { failed(); return; } }   // only the licence: no empty row
      setData(any ? row : null); show();
    });
  };

  const read = async () => {
    const { data, error } = await table().select("player_id, avs_number, address, email, photo").eq("player_id", playerId).maybeSingle();
    if (error) { box.innerHTML = title + `<p class="pc-error" role="alert">${e(_t("This part couldn't be loaded — close the card and try again."))}</p>`; return; }
    setData(data || null); show();
  };

  (async () => {
    try {
      const { data: status, error } = await supabaseClient.rpc("private_data_access", { p_player: playerId });
      if (error) { console.warn("Personal data:", error.message); return; }   // step103 not run yet: the card works without this part
      if (status === "open") await read();
      else if (status === "code") locked();
      else if (["accept", "turn_on", "needs_admin"].includes(status)) closed(status);
      // Whoever may not see them is not told they exist; the platform account is told why, because it can open them
      else if (typeof isPlatformController !== "undefined" && isPlatformController) box.innerHTML = title + `<p class="pc-note">${e(_t("Not available in this club: your account has to be an active admin of the whole club, and the club has to be on the list of clubs with personal data."))}</p>`;
    } catch (err) { console.warn("Personal data:", err); }
  })();
  return me;
}
