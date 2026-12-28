/*
 * shared/core/password.js
 *
 * Passwords: the shortest one allowed, and the "Create one for me" button that writes a random one.
 * The random password is made in this browser and goes nowhere until the person saves it.
 * Supabase has its own minimum (Authentication, settings): keep both numbers the same.
 *
 * Offers: PIVOT_PASSWORD_MIN · pivotMakePassword() · pivotPasswordHelp(field, repeat) → { show(yes) }
 */
const PIVOT_PASSWORD_MIN = 12;

// Capital letters, small letters and numbers, at least one of each. Without 0 O 1 l I, which look the same on paper.
function pivotMakePassword(length = PIVOT_PASSWORD_MIN) {
  const kinds = [/[A-Z]/, /[a-z]/, /[2-9]/], signs = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const top = 256 - (256 % signs.length);   // the numbers above would make the first signs come out more often
  for (;;) {
    let out = "";
    while (out.length < length) { const n = crypto.getRandomValues(new Uint8Array(1))[0]; if (n < top) out += signs[n % signs.length]; }
    if (kinds.every((k) => k.test(out))) return out;
  }
}

// Under a field for a NEW password: the rule, "Create one for me", "Show" and "Copy". repeat: the second field, if there is one.
function pivotPasswordHelp(field, repeat) {
  const box = document.createElement("div"); box.className = "pw-help";
  box.innerHTML = `<p class="hint">${escapeHtml(_t("At least {n} characters.", { n: PIVOT_PASSWORD_MIN }))}</p><div class="pw-tools"></div><p class="hint pw-note" role="status"></p>`;
  const tools = box.querySelector(".pw-tools"), note = box.querySelector(".pw-note"), both = [field, repeat].filter(Boolean);
  const button = (text, act) => { const b = document.createElement("button"); b.type = "button"; b.className = "pw-btn"; b.textContent = _t(text); b.addEventListener("click", act); tools.appendChild(b); return b; };
  const see = (yes) => { both.forEach((f) => { f.type = yes ? "text" : "password"; }); eye.textContent = _t(yes ? "Hide" : "Show"); };
  button("Create one for me", () => {
    const word = pivotMakePassword(); both.forEach((f) => { f.value = word; }); see(true); copy.hidden = false;
    note.textContent = _t("Save it now: let your phone or browser remember it, or copy it to a safe place.");
  });
  const eye = button("Show", () => see(field.type === "password"));
  const copy = button("Copy", async () => {
    try { await navigator.clipboard.writeText(field.value); note.textContent = _t("Copied. Paste it in a safe place."); }
    catch (e) { see(true); field.select(); note.textContent = _t("Couldn't copy it — select it and copy it by hand."); }
  });
  copy.hidden = true;
  (repeat || field).insertAdjacentElement("afterend", box);
  return { show(yes) { box.hidden = !yes; if (!yes) { see(false); copy.hidden = true; note.textContent = ""; } } };
}
