/*
 * shared/core/password.js
 *
 * Passwords: the rule for a new one, and the "Let PlayPivot suggest one" button that writes a random one.
 * The random password is made in this browser and goes nowhere until the person saves it.
 * Supabase has the same rule (Authentication, Email): 12 characters, "Lowercase, uppercase letters and digits". Keep both the
 * same. The random ones also have a symbol, so they are valid if Supabase asks for symbols one day.
 *
 * Offers: PIVOT_PASSWORD_MIN · pivotPasswordProblem(text) → what is wrong, or "" · pivotMakePassword() · pivotPasswordHelp(field, repeat) → { show(yes), suggested() }
 *         pivotCopyPassword(field, note)
 */
const PIVOT_PASSWORD_MIN = 12;

function pivotPasswordProblem(text) {
  if (text.length < PIVOT_PASSWORD_MIN) return _t("The password needs at least {n} characters.", { n: PIVOT_PASSWORD_MIN });
  return [/[A-Z]/, /[a-z]/, /[0-9]/].every((k) => k.test(text)) ? "" : _t("The password needs capital letters, small letters and numbers.");
}

// Capital letters, small letters, numbers and symbols, at least one of each. Without 0 O 1 l I, which look the same on
// paper, and with symbols that every keyboard has.
function pivotMakePassword(length = PIVOT_PASSWORD_MIN) {
  const kinds = [/[A-Z]/, /[a-z]/, /[2-9]/, /[!#%*+=?-]/], signs = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#%*+=?-";
  const top = 256 - (256 % signs.length);   // the numbers above would make the first signs come out more often
  for (;;) {
    let out = "";
    while (out.length < length) { const n = crypto.getRandomValues(new Uint8Array(1))[0]; if (n < top) out += signs[n % signs.length]; }
    if (kinds.every((k) => k.test(out))) return out;
  }
}

async function pivotCopyPassword(field, note) {
  try { await navigator.clipboard.writeText(field.value); note.textContent = _t("Copied. Paste it in a safe place."); return true; }
  catch (e) { field.select(); note.textContent = _t("Couldn't copy it — select it and copy it by hand."); return false; }
}

// Under a field for a NEW password: the rule, "Let PlayPivot suggest one", "Show" and "Copy". repeat: the second field, if there is one.
function pivotPasswordHelp(field, repeat) {
  const box = document.createElement("div"); box.className = "pw-help";
  box.innerHTML = `<p class="hint">${escapeHtml(_t("At least {n} characters, with capital letters, small letters and numbers.", { n: PIVOT_PASSWORD_MIN }))}</p><div class="pw-tools"></div><p class="hint pw-note" role="status"></p>`;
  let suggestion = "";
  const tools = box.querySelector(".pw-tools"), note = box.querySelector(".pw-note"), both = [field, repeat].filter(Boolean);
  const button = (text, act) => { const b = document.createElement("button"); b.type = "button"; b.className = "pw-btn"; b.textContent = _t(text); b.addEventListener("click", act); tools.appendChild(b); return b; };
  const see = (yes) => { both.forEach((f) => { f.type = yes ? "text" : "password"; }); eye.textContent = _t(yes ? "Hide" : "Show"); };
  button("Let PlayPivot suggest one", () => {
    const word = suggestion = pivotMakePassword(); both.forEach((f) => { f.value = word; }); see(true); copy.hidden = false;
    note.textContent = _t("Save it now: let your phone or browser remember it, or copy it to a safe place.");
  });
  const eye = button("Show", () => see(field.type === "password"));
  const copy = button("Copy", async () => { if (!(await pivotCopyPassword(field, note))) see(true); });
  copy.hidden = true;
  (repeat || field).insertAdjacentElement("afterend", box);
  return { suggested: () => !!suggestion && field.value === suggestion, show(yes) { box.hidden = !yes; if (!yes) { see(false); copy.hidden = true; note.textContent = ""; } } };
}
