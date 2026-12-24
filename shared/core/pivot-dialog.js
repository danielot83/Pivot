/*
 * shared/core/pivot-dialog.js
 *
 * PlayPivot's own dialogs instead of the browser's: pivotConfirm, pivotPrompt and pivotAlert. They
 * wait for the answer (use await), are translated, and paint dangerous actions in red.
 *
 * Contents of this file (search for the title):
 *   1. Preparation
 *   2. Showing one dialog
 *   3. Queue and public functions
 *   4. Notices that close by themselves
 */
// PlayPivot — diálogos propios (paquete E del informe de director técnico, 2026-12-02).
// Sustituyen a confirm() / prompt() / alert() del navegador, que se ven distinto en cada móvil, salen con el título
// del navegador y en FR/ES no se traducen. Son ASÍNCRONOS (devuelven una promesa):
//   if (!await pivotConfirm("Delete this?")) return;
//   const name = await pivotPrompt("New name:", "Senior");      // texto, o null si se cancela
//   await pivotAlert("Couldn't save that.");
// Opciones (3.er parámetro de confirm/prompt, 2.º de alert): { ok: "Delete", cancel: "Keep", danger: true|false }.
// Si no se indica `danger`, se deduce del texto (Delete/Remove/Supprimer/Eliminar/…) para pintar el botón en rojo
// y dejar el foco en «Cancelar» (evita borrar con un Enter sin querer).
// Teclado: Esc cancela, Enter acepta, Tab no se sale del diálogo. Al cerrar, el foco vuelve a donde estaba.
// Si este fichero no se carga, i18n.js deja versiones que usan los diálogos nativos (la app sigue funcionando).
(function () {
  // Pruebas automáticas antiguas: window.__PIVOT_NATIVE_DIALOGS = true -> se usan los nativos y los tests siguen igual.
  if (window.__PIVOT_NATIVE_DIALOGS) return;

  // ============================================================================
  // 1. PREPARATION
  // Finds out if the action is dangerous and keeps a queue, so that two dialogs never overlap.
  // ============================================================================

  var tr = function (s) { try { return typeof window._t === "function" ? window._t(s) : s; } catch (e) { return s; } };
  var DANGER = /^\s*[¿¡]?\s*(delete|remove|really sure|are you sure you want to delete|permanently|supprimer|retirer|effacer|vraiment|eliminar|borrar|quitar|seguro|¿seguro)/i;
  var REMOVE = /^\s*[¿¡]?\s*(remove|retirer|quitar)/i;
  var queue = [];
  var busy = false;
  var seq = 0;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // ============================================================================
  // 2. SHOWING ONE DIALOG
  // Builds the window, handles Escape, Enter and Tab, and returns the answer.
  // ============================================================================

  function run(job) {
    var id = ++seq;
    var previous = document.activeElement;
    var kind = job.kind, opts = job.opts || {};
    var message = tr(String(job.message == null ? "" : job.message));
    var danger = opts.danger != null ? !!opts.danger : (kind === "confirm" && DANGER.test(String(job.message || "")));

    var overlay = el("div", "pv-dialog-overlay");
    var box = el("div", "pv-dialog");
    box.setAttribute("role", danger ? "alertdialog" : "dialog");
    box.setAttribute("aria-modal", "true");
    var msg = el("div", "pv-dialog-msg", message);
    msg.id = "pv-dialog-msg-" + id;
    box.setAttribute("aria-labelledby", msg.id);
    box.appendChild(msg);

    var input = null;
    if (kind === "prompt") {
      input = el("input", "pv-dialog-input");
      input.type = "text";
      input.value = job.def == null ? "" : String(job.def);
      input.setAttribute("aria-labelledby", msg.id);
      input.autocomplete = "off";
      box.appendChild(input);
    }

    var actions = el("div", "pv-dialog-actions");
    var cancelBtn = null;
    if (kind !== "alert") {
      cancelBtn = el("button", "pv-dialog-btn", opts.cancel ? tr(opts.cancel) : tr("Cancel"));
      cancelBtn.type = "button";
      actions.appendChild(cancelBtn);
    }
    var okLabel = opts.ok ? tr(opts.ok) : (danger ? (REMOVE.test(String(job.message || "")) ? tr("Remove") : tr("Delete")) : tr("OK"));
    var okBtn = el("button", "pv-dialog-btn pv-dialog-ok" + (danger ? " danger" : ""), okLabel);
    okBtn.type = "button";
    actions.appendChild(okBtn);
    box.appendChild(actions);
    overlay.appendChild(box);

    return new Promise(function (resolve) {
      var closed = false;
      function finish(value) {
        if (closed) return;
        closed = true;
        document.removeEventListener("keydown", onKey, true);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        try { if (previous && previous.focus && document.contains(previous)) previous.focus(); } catch (e) { /* sin foco no pasa nada */ }
        resolve(value);
      }
      var cancelValue = kind === "confirm" ? false : (kind === "prompt" ? null : undefined);
      var okValue = function () { return kind === "confirm" ? true : (kind === "prompt" ? input.value : undefined); };
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(cancelValue); return; }
        if (e.key === "Enter" && kind === "prompt" && document.activeElement === input) { e.preventDefault(); finish(okValue()); return; }
        if (e.key === "Tab") {
          var f = Array.prototype.filter.call(box.querySelectorAll("button, input"), function (x) { return !x.disabled; });
          if (!f.length) return;
          var first = f[0], last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
          else if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        }
      }
      okBtn.addEventListener("click", function () { finish(okValue()); });
      if (cancelBtn) cancelBtn.addEventListener("click", function () { finish(cancelValue); });
      overlay.addEventListener("mousedown", function (e) { if (e.target === overlay && kind !== "alert") finish(cancelValue); });
      document.addEventListener("keydown", onKey, true);
      document.body.appendChild(overlay);
      if (kind === "prompt") { input.focus(); input.select(); }
      else if (danger && cancelBtn) cancelBtn.focus();
      else okBtn.focus();
    });
  }

  // ============================================================================
  // 3. QUEUE AND PUBLIC FUNCTIONS
  // What the rest of the app calls.
  // ============================================================================

  function pump() {
    if (busy) return;
    var job = queue.shift();
    if (!job) return;
    busy = true;
    run(job).then(function (v) { busy = false; job.resolve(v); pump(); }, function () { busy = false; job.resolve(job.kind === "confirm" ? false : null); pump(); });
  }
  function enqueue(kind, message, def, opts) {
    return new Promise(function (resolve) { queue.push({ kind: kind, message: message, def: def, opts: opts, resolve: resolve }); pump(); });
  }

  window.pivotConfirm = function (message, opts) { return enqueue("confirm", message, null, opts); };
  window.pivotPrompt = function (message, def, opts) { return enqueue("prompt", message, def, opts); };
  window.pivotAlert = function (message, opts) { return enqueue("alert", message, null, opts); };
})();

// ============================================================================
// 4. NOTICES THAT CLOSE BY THEMSELVES
// The floating notice at the bottom of a page (#msg) used to stay forever and cover buttons on a
// phone. Short good news close after 8 seconds; errors and long texts stay until the user taps the
// notice or presses Esc. Match day has its own version (with .msg-row) and is left alone.
// ============================================================================
(function () {
  function start() {
    var el = document.getElementById("msg"), timer = null;
    if (!el) return;
    function mine() { return /\b(success|error)\b/.test(el.className) && !el.querySelector(".msg-row") && getComputedStyle(el).position === "fixed"; }
    function hide() { if (!mine()) return; clearTimeout(timer); el.className = "msg"; el.textContent = ""; }
    var css = document.createElement("style");
    css.textContent = "#msg[data-closable]{cursor:pointer;padding-right:38px}#msg[data-closable]::after{content:'\\00d7';position:absolute;top:6px;right:12px;font-size:20px;line-height:1;opacity:.6}";
    document.head.appendChild(css);
    new MutationObserver(function () {
      clearTimeout(timer);
      if (!mine()) { el.removeAttribute("data-closable"); return; }
      el.setAttribute("data-closable", "");
      if (el.classList.contains("success") && el.textContent.length <= 160) timer = setTimeout(hide, 8000);
    }).observe(el, { attributes: true, attributeFilter: ["class"], childList: true });
    el.addEventListener("click", hide);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
