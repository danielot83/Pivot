/*
 * modules/login/login.js
 *
 * Log in, create an account (with a new club, joining one, or without a club) and set a new password.
 * Everything after logging in happens in the Dashboard.
 *
 * Contents of this file (search for the title):
 *   1. Connection
 *   2. Password-reset link
 *   3. Address used in e-mails
 *   4. Page elements and messages
 *   5. Log in or sign up
 *   6. Choosing a club and a team
 *   7. Forgotten password
 *   8. Create the account or log in
 *   9. Already logged in
 *  10. Enter key
 *
 * Address with ?change=1: a person already logged in changes their password (button in Settings).
 */
  // -----------------------------------------------------------------------
  // Connection to YOUR real Supabase project (project ref: eeucbnhqsnfitzwzghtg)
  // -----------------------------------------------------------------------

  // ============================================================================
  // 1. CONNECTION
  // Database connection. The key is the public one; the rules in the database decide what each
  // person can read.
  // ============================================================================
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";

  // ============================================================================
  // 2. PASSWORD-RESET LINK
  // Must run before the client is created, because Supabase removes the "#..." part of the address.
  // Remembers that the user came to choose a new password.
  // ============================================================================

  // ¿Se llega por el enlace de «cambiar la contraseña»? Hay que mirarlo ANTES de crear el cliente: Supabase borra el #… de la dirección.
  // Ese enlace ya deja la sesión abierta, así que sin esto la página se iba al panel antes de poder escribir la contraseña nueva.
  // Se apunta en la pestaña para que recargar la página no se salte el paso (el enlace solo sirve una vez).
  const RECOVERY_KEY = "pivot_password_recovery";
  const recovery = {
    pending() { try { return sessionStorage.getItem(RECOVERY_KEY) === "1"; } catch (e) { return this.here; } },
    start() { this.here = true; try { sessionStorage.setItem(RECOVERY_KEY, "1"); } catch (e) {} },
    end() { this.here = false; try { sessionStorage.removeItem(RECOVERY_KEY); } catch (e) {} },
  };
  if (/[#&]type=recovery(&|$)/.test(window.location.hash)) recovery.start();

  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  // ============================================================================
  // 3. ADDRESS USED IN E-MAILS
  // Confirmation and reset e-mails always point to /login.html, the address allowed in Supabase; the
  // server forwards it here.
  // ============================================================================

  // A dónde llevan los correos de Supabase (confirmar la cuenta, cambiar la contraseña). Es /login.html en la raíz A PROPÓSITO, aunque la
  // página viva en modules/login/: es la dirección autorizada en Supabase, y el servidor la reenvía aquí con su código (tools/deploy/old-addresses.js).
  const MAIL_LANDING = pivotUrl("") + "login.html";

  // ============================================================================
  // 4. PAGE ELEMENTS AND MESSAGES
  // Shortcuts to the page elements and the message bar.
  // ============================================================================

  let mode = "login"; // or "signup"
  const wantsChange = /[?&]change=1(&|$)/.test(window.location.search);

  const els = {
    title: document.getElementById("form-title"),
    sub: document.getElementById("form-sub"),
    nameField: document.getElementById("name-field"),
    fullName: document.getElementById("full_name"),
    clubChoiceField: document.getElementById("club-choice-field"),
    createClubField: document.getElementById("create-club-field"),
    joinClubField: document.getElementById("join-club-field"),
    clubName: document.getElementById("club_name"),
    joinOrg: document.getElementById("join_org"),
    joinTeam: document.getElementById("join_team"),
    joinTeamNewFields: document.getElementById("join-team-new-fields"),
    joinTeamNewName: document.getElementById("join_team_new_name"),
    joinTeamNewCategory: document.getElementById("join_team_new_category"),
    joinTeamNewGender: document.getElementById("join_team_new_gender"),
    joinTeamNewSeason: document.getElementById("join_team_new_season"),
    email: document.getElementById("email"),
    password: document.getElementById("password"),
    submitBtn: document.getElementById("submit-btn"),
    toggleText: document.getElementById("toggle-text"),
    toggleLink: document.getElementById("toggle-link"),
    msg: document.getElementById("msg"),
    authScreen: document.getElementById("auth-screen"),
  };

  function showMessage(text, type) {
    els.msg.textContent = (type === "error" ? "⚠ " : "✓ ") + _t(text);
    els.msg.className = "msg " + type;
    els.msg.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // Tools for a new password: only when signing up, and on the "new password" screen.
  const signupHelp = pivotPasswordHelp(els.password);
  pivotPasswordHelp(document.getElementById("new-password"), document.getElementById("new-password-confirm"));
  signupHelp.show(false);
  const SHORT_PASSWORD = () => _t("The password needs at least {n} characters.", { n: PIVOT_PASSWORD_MIN });

  function clearMessage() {
    els.msg.className = "msg";
    els.msg.textContent = "";
  }

  // ============================================================================
  // 5. LOG IN OR SIGN UP
  // Switches the same form between the two modes.
  // ============================================================================

  function setMode(newMode) {
    document.getElementById("terms-version-inline").textContent = " " + _t("(version {v})", { v: TERMS_VERSION });
    mode = newMode;
    clearMessage();
    signupHelp.show(mode === "signup");
    els.password.autocomplete = mode === "signup" ? "new-password" : "current-password";   // the browser offers to save it
    if (mode === "login") {
      els.title.textContent = "Log in";
      els.sub.textContent = "Access your PlayPivot workspace.";
      els.nameField.style.display = "none";
      document.getElementById("terms-field").style.display = "none";
      els.clubChoiceField.style.display = "none";
      document.getElementById("forgot-password-row").style.display = "block";
      els.submitBtn.textContent = "Log in";
      els.toggleText.textContent = "Don't have an account yet?";
      els.toggleLink.textContent = "Create one";
    } else {
      els.title.textContent = "Create an account";
      els.sub.textContent = "Your account, then create your own club/association or join one that's already on PlayPivot.";
      els.nameField.style.display = "block";
      document.getElementById("terms-field").style.display = "block";
      els.clubChoiceField.style.display = "block";
      document.getElementById("forgot-password-row").style.display = "none";
      els.submitBtn.textContent = "Create my account";
      els.toggleText.textContent = "Already have an account?";
      els.toggleLink.textContent = "Log in";
      loadJoinableOrgs();
    }
  }

  // ============================================================================
  // 6. CHOOSING A CLUB AND A TEAM
  // Fills the club and team lists for people who want to join, including "my team isn't listed".
  // ============================================================================

  // -----------------------------------------------------------------------
  // Choix "créer un club" / "rejoindre un club existant"
  // -----------------------------------------------------------------------
  document.querySelectorAll('input[name="club_mode"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      const mode2 = document.querySelector('input[name="club_mode"]:checked').value;
      els.createClubField.style.display = mode2 === "create" ? "block" : "none";
      els.joinClubField.style.display = mode2 === "join" ? "block" : "none";
    });
  });

  async function loadJoinableOrgs() {
    els.joinOrg.innerHTML = "<option>" + _t("Loading…") + "</option>";
    try {
      const { data, error } = await supabaseClient
        .from("organizations")
        .select("id, name")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      els.joinOrg.innerHTML = "";
      if (!data || data.length === 0) {
        els.joinOrg.innerHTML = "<option value=''>" + _t("None yet — create the first one!") + "</option>";
        return;
      }
      data.forEach((org) => {
        const opt = document.createElement("option");
        opt.value = org.id;
        opt.textContent = org.name;
        opt.setAttribute("data-i18n-skip", "");
        els.joinOrg.appendChild(opt);
      });
      loadTeamsForJoinOrg(els.joinOrg.value);
    } catch (err) {
      els.joinOrg.innerHTML = "<option value=''>" + _t("Couldn't load the list") + "</option>";
    }
  }

  // -----------------------------------------------------------------------
  // Nico (coach nuevo), vía Dani, 2026-09-16: además del club, poder
  // elegir el EQUIPO concreto dentro de ese club (p.ej. "Dell" tiene U8 y
  // U10) -- o, si el equipo todavía no existe, pedir que se cree, sujeto
  // a aprobación del admin del club (ver database/step78_join_team_picker.sql,
  // que además deja ver esta lista de equipos ANTES de tener cuenta).
  // -----------------------------------------------------------------------
  let joinTeamOptions = [];

  els.joinTeamNewCategory.innerHTML = TEAM_CATEGORY_OPTIONS.map((c) => `<option value="${c}">${c || escapeHtml(_t("No category"))}</option>`).join("");
  els.joinTeamNewGender.innerHTML = TEAM_GENDER_OPTIONS.map((g) => `<option value="${g}">${escapeHtml(g ? _t(g) : g)}</option>`).join("");
  (function fillJoinSeasons() {
    const { seasons, current } = guessSeasonOptions();
    els.joinTeamNewSeason.innerHTML = seasons.map((s) => `<option value="${s}" ${s === current ? "selected" : ""}>${s}${s === current ? " " + escapeHtml(_t("(current)")) : ""}</option>`).join("");
  })();

  async function loadTeamsForJoinOrg(orgId) {
    els.joinTeam.innerHTML = '<option value="">' + _t("Loading…") + '</option>';
    els.joinTeamNewFields.style.display = "none";
    if (!orgId) { els.joinTeam.innerHTML = '<option value="" disabled selected>' + _t("Choose your team…") + '</option>'; return; }
    const { data, error } = await supabaseClient
      .from("teams")
      .select("season, team, team_category, team_gender")
      .eq("organization_id", orgId)
      .order("team");
    joinTeamOptions = error ? [] : (data || []);
    const teamLabel = (t) => {
      const bits = [t.team_category, t.team_gender ? _t(t.team_gender) : ""].filter(Boolean).join(" · ");
      return (bits ? `${t.team} — ${bits}` : t.team) + ` (${t.season})`;
    };
    // Dani, 2026-09-16: "Whole club" ya no es una opción que quien pide
    // unirse pueda elegir para sí mismo -- ver el mismo comentario en
    // dashboard.html (openJoinClubModal) para el porqué. El admin sigue
    // pudiendo poner a alguien a "Whole club" después, desde Settings →
    // Members, con pleno conocimiento de causa.
    els.joinTeam.innerHTML =
      '<option value="" disabled selected>' + escapeHtml(_t("Choose your team…")) + '</option>' +
      joinTeamOptions.map((t, i) => `<option value="${i}" data-i18n-skip>${escapeHtml(teamLabel(t))}</option>`).join("") +
      '<option value="__new__">' + escapeHtml(_t("+ My team isn't listed — request a new one")) + '</option>';
  }

  els.joinOrg.addEventListener("change", () => loadTeamsForJoinOrg(els.joinOrg.value));
  els.joinTeam.addEventListener("change", () => {
    els.joinTeamNewFields.style.display = els.joinTeam.value === "__new__" ? "block" : "none";
  });

  els.toggleLink.addEventListener("click", () => setMode(mode === "login" ? "signup" : "login"));

  // ============================================================================
  // 7. FORGOTTEN PASSWORD
  // Sends the reset e-mail, shows the "new password" screen and saves the new password.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Recuperar contraseña -- pide el email, Supabase manda un enlace que
  // vuelve aquí mismo con una sesión de recuperación (ver más abajo,
  // "PASSWORD_RECOVERY").
  // -----------------------------------------------------------------------
  document.getElementById("forgot-password-link").addEventListener("click", async () => {
    const typed = els.email.value.trim();
    const email = typed || prompt(_t("Which email is your account under?"));
    if (!email) return;
    try {
      const redirectTo = MAIL_LANDING;
      const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      showMessage(_t("If {email} has an account, a reset link is on its way — check your inbox.", { email }), "success");
    } catch (err) {
      showMessage(err.message || "Couldn't send that right now.", "error");
    }
  });

  // Quelqu'un arrive ici via le lien de l'email -- Supabase émet cet
  // événement et donne une session valable juste pour changer le mot de
  // passe, rien d'autre.
  supabaseClient.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") showResetScreen();
  });

  // why: "link" (came from the e-mail: a new password must be chosen), "change" (asked for it in Settings) or "short" (their
  // old password is too short). The last two can be left for later.
  function showResetScreen(why = "link") {
    if (why === "link") recovery.start();
    document.getElementById("later-row").style.display = why === "link" ? "none" : "block";
    document.getElementById("later-link").textContent = why === "short" ? _t("Not now") : _t("Cancel");
    if (why === "short") document.getElementById("reset-sub").textContent = _t("Your password is short. For your safety, choose one with at least {n} characters.", { n: PIVOT_PASSWORD_MIN });
    document.getElementById("auth-screen").style.display = "none";
    document.getElementById("reset-password-screen").style.display = "block";
  }

  document.getElementById("later-link").addEventListener("click", () => { window.location.href = wantsChange ? "../settings/settings.html#account" : "../dashboard/dashboard.html"; });

  document.getElementById("save-new-password-btn").addEventListener("click", async () => {
    const resetMsg = document.getElementById("reset-msg");
    const showResetMsg = (text, type) => {
      resetMsg.textContent = (type === "error" ? "⚠ " : "✓ ") + _t(text);
      resetMsg.className = "msg " + type;
      resetMsg.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    const p1 = document.getElementById("new-password").value;
    const p2 = document.getElementById("new-password-confirm").value;
    if (p1.length < PIVOT_PASSWORD_MIN) { showResetMsg(SHORT_PASSWORD(), "error"); return; }
    if (p1 !== p2) { showResetMsg("Those two don't match.", "error"); return; }
    const saveBtn = document.getElementById("save-new-password-btn");
    saveBtn.disabled = true;
    try {
      let { error } = await supabaseClient.auth.updateUser({ password: p1 });
      if (error && error.code === "insufficient_aal") {   // somebody with a phone code: Supabase asks for it before changing the password
        if (!(await pivotPhoneCode())) { saveBtn.disabled = false; return; }
        ({ error } = await supabaseClient.auth.updateUser({ password: p1 }));
      }
      if (error) throw error;
      recovery.end();
      showResetMsg("Password updated — taking you in…", "success");
      setTimeout(() => { window.location.href = "../dashboard/dashboard.html"; }, 1200);
    } catch (err) {
      saveBtn.disabled = false;
      showResetMsg(err.message || "Couldn't update that right now.", "error");
    }
  });

  // ============================================================================
  // 8. CREATE THE ACCOUNT OR LOG IN
  // Checks the form, creates the account or logs in. The club request is kept in this browser and
  // the Dashboard completes it.
  // ============================================================================

  // Lit le choix "créer" ou "rejoindre" du formulaire d'inscription, AVANT
  // d'avoir une session (donc avant de pouvoir écrire quoi que ce soit en
  // base) -- c'est pour ça que ça reste ici et pas dans dashboard.html.
  function readClubActionFromForm() {
    const mode2 = document.querySelector('input[name="club_mode"]:checked').value;
    if (mode2 === "none") return { type: "none" };
    if (mode2 === "join") {
      const orgId = els.joinOrg.value;
      if (!orgId) return null;
      const action = { type: "join", orgId };
      // Dani, 2026-09-16: "no es justamente el rol del administrador"
      // decidir quién ve el club entero -- se quita "Whole club" de este
      // desplegable (quien pide unirse ya no puede autoconcederse ese
      // alcance sin que nadie lo revise) y se exige elegir un equipo
      // concreto, o pedir uno nuevo. Si el admin quiere que alguien vea
      // el club entero, lo decide él mismo después, en Settings →
      // Members -- ese control ya existía, no hace falta nada nuevo ahí.
      if (els.joinTeam.value === "__new__") {
        const name = els.joinTeamNewName.value.trim();
        if (!name) { els.joinTeamNewName.focus(); return null; }
        action.teamIsNew = true;
        action.teamName = name;
        action.teamCategory = els.joinTeamNewCategory.value;
        action.teamGender = els.joinTeamNewGender.value;
        action.teamSeason = els.joinTeamNewSeason.value;
      } else if (els.joinTeam.value !== "") {
        const t = joinTeamOptions[parseInt(els.joinTeam.value, 10)];
        if (t) { action.teamName = t.team; action.teamSeason = t.season; }
      } else {
        els.joinTeam.focus();
        return null;
      }
      return action;
    }
    const clubName = els.clubName.value.trim();
    if (!clubName) return null;
    return { type: "create", clubName };
  }

  // Une fois connecté, tout le reste (compléter la création/demande de
  // club en attente, voir les demandes à approuver, la grille de modules,
  // les statistiques) vit dans dashboard.html -- pas ici. login.html ne
  // s'occupe que de la connexion elle-même.
  function showLoggedInState() {
    recovery.end();
    window.location.href = "../dashboard/dashboard.html";
  }

  els.submitBtn.addEventListener("click", async () => {
    clearMessage();
    const email = els.email.value.trim();
    const password = els.password.value;

    if (!email || !password) {
      showMessage("Email and password are required.", "error");
      return;
    }
    if (mode === "signup" && !document.getElementById("terms_accept_check").checked) {
      showMessage("Please read and accept the Privacy & Terms box above first.", "error");
      return;
    }

    if (mode === "signup" && password.length < PIVOT_PASSWORD_MIN) { showMessage(SHORT_PASSWORD(), "error"); return; }

    els.submitBtn.disabled = true;
    try {
      if (mode === "signup") {
        const full_name = els.fullName.value.trim();
        const clubAction = readClubActionFromForm();
        if (!clubAction) {
          showMessage("Tell us the name, or pick one to join.", "error");
          els.submitBtn.disabled = false;
          return;
        }
        const { data, error } = await supabaseClient.auth.signUp({
          email,
          password,
          options: {
            data: { full_name },
            // Sans ceci, Supabase renvoie vers la "Site URL" par défaut du
            // projet (souvent localhost si jamais configurée) après avoir
            // cliqué le lien de confirmation dans l'email -- ce qui
            // ressemble à une erreur alors que le compte est bien créé.
            emailRedirectTo: MAIL_LANDING,
          },
        });
        if (error) throw error;
        localStorage.setItem("pivot_pending_terms_accept", TERMS_VERSION);
        // on garde toujours l'action de côté de la même façon, que la
        // session soit immédiate ou non -- un seul chemin de code, plus
        // simple à suivre et moins risqué qu'avoir deux mécanismes différents
        // -- sauf "none" : rien à faire côté club, pas la peine de le garder
        if (clubAction.type !== "none") localStorage.setItem("pivot_pending_club_action", JSON.stringify(clubAction));
        if (data.session) {
          // some Supabase projects log the user in immediately without an
          // email confirmation step, depending on the project's settings
          await showLoggedInState(data.user);
        } else {
          // pas encore de session tant que l'e-mail n'est pas confirmé --
          // switchMode d'abord (il efface le message en changeant d'écran),
          // ENSUITE afficher le message de succès -- sinon il serait
          // effacé aussitôt affiché.
          setMode("login");
          showMessage(
            "Account created! Check your inbox to confirm your email, then come back to log in.",
            "success"
          );
        }
      } else {
        const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (password.length < PIVOT_PASSWORD_MIN) showResetScreen("short");   // they are in; nobody is left out for an old password
        else await showLoggedInState(data.user);
      }
    } catch (err) {
      showMessage(err.message || "Something went wrong.", "error");
    } finally {
      els.submitBtn.disabled = false;
    }
  });

  // ============================================================================
  // 9. ALREADY LOGGED IN
  // With an open session, goes straight to the Dashboard - unless a new password still has to be
  // chosen.
  // ============================================================================

  // If already logged in (session remembered by the browser), skip
  // straight to the "logged in" screen when the page loads.
  supabaseClient.auth.getSession().then(({ data }) => {
    if (!data.session) {   // enlace caducado o ya usado: queda la pantalla de entrar
      recovery.end();
      if (window.pivotSessionExpired) els.sub.textContent = _t("You had not used PlayPivot for 30 days, so please log in again.");
      return;
    }
    if (recovery.pending()) showResetScreen(); else if (wantsChange) showResetScreen("change"); else showLoggedInState(data.session.user);
  });

  // ============================================================================
  // 10. ENTER KEY
  // Pressing Enter in a field submits the screen being shown.
  // ============================================================================

  // Convenience only, added on top of the logic above and touching none of it:
  // pressing Enter inside a field submits the screen you are on.
  (function () {
    function submitOn(fieldIds, buttonId) {
      fieldIds.forEach(function (id) {
        var field = document.getElementById(id);
        if (!field) return;
        field.addEventListener("keydown", function (e) {
          if (e.key !== "Enter") return;
          e.preventDefault();
          var btn = document.getElementById(buttonId);
          if (btn && !btn.disabled) btn.click();
        });
      });
    }
    submitOn(["email", "password", "full_name", "club_name"], "submit-btn");
    submitOn(["new-password", "new-password-confirm"], "save-new-password-btn");
  })();
