/*
 * modules/legal/privacy.js
 *
 * Terms of Use and Privacy Policy: fills in the version and the operator's details, and tells a
 * logged-in user which version they accepted and when.
 */
  document.getElementById("version-badge").textContent = _t("Version {v}", { v: TERMS_VERSION });

  // Quién opera PlayPivot / tribunales / región de la base de datos: se leen de
  // PIVOT_LEGAL en terms-version.js (una sola fuente). Si un dato aún no está
  // rellenado se usa un texto neutro (traducible), nunca un hueco vacío.
  (function fillOperator() {
    const L = (typeof PIVOT_LEGAL === "object" && PIVOT_LEGAL) || {};
    const fill = (cls, text) => document.querySelectorAll("." + cls).forEach((el) => { el.textContent = text; });
    fill("op-name", L.operatorName || _t("the PlayPivot team"));
    fill("op-contact", L.contact || _t("through the “Contact us” link inside the app (Dashboard, bottom of the page)"));
    fill("op-court", L.court || _t("Lausanne, Switzerland"));
    fill("op-region", L.dbRegion || _t("the region configured for our database project (we will name it here as soon as it is confirmed)"));
  })();

  // La barra lateral funciona haya o no sesión iniciada -- esta página se
  // puede ver sin cuenta todavía (ej. desde el login, antes de registrarse).
  pivotInitSidebarChrome();

  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  document.getElementById("logout-btn").addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  // Si hay sesión iniciada, muestra qué versión aceptó esta persona la última
  // vez (del registro terms_acceptances, no de un resumen) y cuándo.
  (async () => {
    try {
      const { data: sessionData } = await supabaseClient.auth.getSession();
      if (!sessionData.session) return;
      const uid = sessionData.session.user.id;
      const { data: profile } = await supabaseClient.from("profiles").select("full_name").eq("id", uid).maybeSingle();
      pivotUpdateSidebarUser((profile && profile.full_name) || sessionData.session.user.email, null);
      const { data: acc } = await supabaseClient.from("terms_acceptances").select("terms_version, accepted_at").eq("user_id", uid).order("accepted_at", { ascending: false }).limit(1);
      const last = acc && acc[0];
      const card = document.getElementById("acceptance-status-card");
      const when = last ? new Date(last.accepted_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "";
      let msg, color = "var(--ink)";
      if (!last) { msg = _t("No record of you accepting this yet (your account may predate this page) — worth reading through below."); color = "var(--accent-deep)"; }
      else if (last.terms_version === TERMS_VERSION) msg = _t("✓ You accepted version {v} on {date}.", { v: last.terms_version, date: when });
      else { msg = _t("You last accepted version {v} on {date}. This page is a newer version — you will be asked to accept it.", { v: last.terms_version, date: when }); color = "var(--accent-deep)"; }
      const strong = document.createElement("strong");
      strong.style.color = color; strong.textContent = msg;
      card.textContent = ""; card.appendChild(strong);
      card.style.display = "block";
    } catch (err) {
      console.error("acceptance status check failed:", err);
    }
  })();
