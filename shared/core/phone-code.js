/*
 * shared/core/phone-code.js
 *
 * The second lock: a code of 6 numbers from an app on the person's phone. Used to go in (login.js), for the personal data of
 * the players (player-private.js) and to change the password. The first time it helps to set the phone up.
 * Supabase keeps and checks the codes; the database decides what needs them (step105, step106).
 *
 * Offers: pivotPhoneCode({ entering }) → true when a right code was given, false if the person closed the window.
 * The colours have a second value because the Log in page does not load pivot.css.
 */
async function pivotPhoneCode({ entering } = {}) {
  const mfa = supabaseClient.auth.mfa, e = escapeHtml, before = document.activeElement;
  const ov = document.createElement("div"); ov.id = "phone-code"; ov.setAttribute("data-i18n-skip", "");
  ov.innerHTML = `<style>
    #phone-code { position: fixed; inset: 0; z-index: 400; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(8,0,38,.55); }
    #phone-code form { box-sizing: border-box; width: 100%; max-width: 440px; max-height: 100%; overflow: auto; margin: 0; padding: 22px; border-radius: 14px; background: #fff; color: var(--ink, #1b1b1f); font-size: 14.5px; line-height: 1.5; text-align: left; }
    #phone-code h2 { margin: 0 0 8px; font-size: 20px; color: inherit; text-transform: none; letter-spacing: 0; } #phone-code p { margin: 0 0 10px; } #phone-code ol { margin: 0 0 12px; padding-left: 20px; } #phone-code li { margin: 0 0 10px; }
    #phone-code img { display: block; width: 180px; height: 180px; margin: 8px 0; background: #fff; } #phone-code code { overflow-wrap: anywhere; font-size: 13px; } #phone-code a { color: var(--accent-deep, #b4480e); }
    #phone-code label { display: block; margin: 0 0 4px; font-weight: 700; } #phone-code input { box-sizing: border-box; width: 170px; padding: 10px 12px; border: 1px solid var(--line, #ddd); border-radius: 8px; font-size: 22px; letter-spacing: 5px; }
    #phone-code .row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; } #phone-code button { width: auto; margin: 0; padding: 10px 18px; border: 1px solid var(--line, #ddd); border-radius: 8px; background: #fff; color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
    #phone-code button[type=submit] { background: var(--accent, #ee6a1b); border-color: transparent; color: #fff; } #phone-code button:disabled { opacity: .55; } #phone-code .bad { color: #b91c1c; margin: 8px 0 0; } #phone-code .bad:empty { display: none; } #phone-code small { display: block; margin-top: 14px; color: var(--muted, #666); }
  </style><form role="dialog" aria-modal="true" aria-label="${e(_t("Code from your phone"))}"><h2>📱 ${e(_t("Code from your phone"))}</h2><div class="what"><p>${e(_t("Loading…"))}</p></div><p class="bad" role="alert"></p><div class="row"><button type="button" class="no">${e(_t("Cancel"))}</button></div></form>`;
  const q = (s) => ov.querySelector(s), bad = (t) => { q(".bad").textContent = t; };
  document.body.appendChild(ov); q(".no").focus();

  return new Promise((resolve) => {
    const end = (v) => { document.removeEventListener("keydown", onKey, true); ov.remove(); if (before && before.isConnected) before.focus({ preventScroll: true }); resolve(v); };
    const onKey = (ev) => {
      if (ev.key === "Escape") { ev.stopPropagation(); end(false); }
      if (ev.key === "Tab") {   // the keyboard stays inside the window
        const all = [...ov.querySelectorAll("a, button, input")].filter((n) => !n.disabled && n.getClientRects().length), last = all[all.length - 1];
        if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); all[0].focus(); }
        if (ev.shiftKey && document.activeElement === all[0]) { ev.preventDefault(); last.focus(); }
      }
    };
    document.addEventListener("keydown", onKey, true);
    q(".no").addEventListener("click", () => end(false));
    q("form").addEventListener("submit", (ev) => ev.preventDefault());

    const ask = (factorId, setup) => {
      const code = `<label for="phone-code-input">${e(_t("The 6 numbers of the Authenticator app"))}</label><input id="phone-code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required>`;
      q(".what").innerHTML = setup
        ? `<p>${e(_t(entering ? "To protect your account, PlayPivot also asks for a code from your phone. You set it up only once, in two minutes." : "The photo and the personal data of the players are behind a second lock. You set it up only once."))}</p><ol>
            <li>${e(_t("On your phone, install a code app: Google Authenticator or Microsoft Authenticator. They are free."))}</li>
            <li>${e(_t("In that app, add an account and scan this picture:"))}<img alt="${e(_t("QR code"))}"><a class="uri">${e(_t("Are you on that phone? Open the code app from here"))}</a><br>${e(_t("Or type this key in the app:"))} <code></code></li>
            <li>${e(_t("Write here the numbers that the app shows. They change every 30 seconds."))}</li></ol>${code}`
        : `<ol>
            <li>${e(_t("Take your phone and open Google Authenticator or Microsoft Authenticator: the app you used the first time."))}</li>
            <li>${e(_t("Look for PlayPivot in it."))}</li>
            <li>${e(_t("Write here the numbers that the app shows. They change every 30 seconds."))}</li></ol>
            <p>${e(_t("The code does not come by SMS or e-mail: it is only in that app."))}</p>${code}`;
      if (entering) q("form").insertAdjacentHTML("beforeend", `<small>${e(_t("This device will not ask again, unless you log out or do not use it for 30 days."))}</small>`);
      q("form").insertAdjacentHTML("beforeend", `<small>${e(_t(setup ? "Keep that app. If you change your phone, move its accounts to the new one first." : "Lost your phone? Write to PlayPivot, so that you can set up another."))}</small>`);
      if (setup) { q("img").src = setup.qr_code; q("code").textContent = setup.secret; if (/^otpauth:/.test(setup.uri)) q(".uri").href = setup.uri; else q(".uri").remove(); }
      q(".row").insertAdjacentHTML("beforeend", `<button type="submit">${e(_t("Check"))}</button>`);
      const input = q("input"), go = q("[type=submit]"); input.focus();
      const check = async () => {
        const digits = input.value.replace(/\D/g, ""); if (go.disabled) return;
        if (digits.length !== 6) { bad(_t("The code has 6 numbers.")); return; }
        go.disabled = true; bad("");
        let error; try { ({ error } = await mfa.challengeAndVerify({ factorId, code: digits })); } catch (err) { error = err; }
        if (!ov.isConnected) return;
        if (!error) { end(true); return; }
        go.disabled = false; input.value = ""; input.focus();
        bad(_t(error.status === 429 ? "Too many tries. Wait a few minutes." : error.status >= 400 && error.status < 500 ? "This code is not right or it has changed. Write the one you see now." : "Couldn't check the code — look at your connection and try again."));
      };
      q("form").addEventListener("submit", check);
      input.addEventListener("input", () => { if (input.value.replace(/\D/g, "").length === 6) check(); });
    };

    (async () => {
      try {
        const { data, error } = await mfa.listFactors(); if (error) throw error;
        const ready = data.totp.find((f) => f.status === "verified");
        if (ready) { if (ov.isConnected) ask(ready.id); return; }
        // Set up and never finished: Supabase does not allow a second one with the same name
        for (const f of data.all.filter((x) => x.factor_type === "totp" && x.status !== "verified")) { const r = await mfa.unenroll({ factorId: f.id }); if (r.error) throw r.error; }
        if (!ov.isConnected) return;
        const made = await mfa.enroll({ factorType: "totp", issuer: "PlayPivot", friendlyName: "PlayPivot" }); if (made.error) throw made.error;
        if (ov.isConnected) ask(made.data.id, made.data.totp);
      } catch (err) { console.warn("Phone code:", err); if (ov.isConnected) { q(".what").innerHTML = ""; bad(_t("The phone code can't be opened now — try again later.")); } }
    })();
  });
}
